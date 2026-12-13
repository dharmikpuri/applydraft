const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const express = require("express");

const app = require("../app");
const { uploadJobPostImage } = require("../config/multer");
const { extractJobPost } = require("../controllers/jobPostController");

const UPLOADS_DIR = path.join(__dirname, "..", "uploads");

// Every file under uploads/, so we can prove nothing new lands on disk
const listUploads = (dir = UPLOADS_DIR) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listUploads(full) : [full];
  });
};

const listen = (handler) =>
  new Promise((resolve) => {
    const server = handler.listen(0, () => resolve(server));
  });

const urlOf = (server, route) => `http://127.0.0.1:${server.address().port}${route}`;

describe("POST /api/job-posts/extract (real app)", () => {
  let server;
  before(async () => {
    server = await listen(app);
  });
  after(() => server.close());

  it("is registered and needs a token", async () => {
    const res = await fetch(urlOf(server, "/api/job-posts/extract"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hr@acme.com" }),
    });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).success, false);
  });
});

// Same middleware chain as the route, minus `protect` (which needs MongoDB)
describe("upload + controller chain", () => {
  let server;
  let uploadsBefore;

  before(async () => {
    const testApp = express();
    testApp.use(express.json({ limit: "2mb" }));
    testApp.post("/extract", uploadJobPostImage, extractJobPost);
    server = await listen(testApp);
    uploadsBefore = listUploads();
  });

  after(() => {
    server.close();
    // Nothing from these requests may be left on disk
    assert.deepEqual(listUploads(), uploadsBefore);
  });

  const postJson = (body) =>
    fetch(urlOf(server, "/extract"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const postForm = (form) => fetch(urlOf(server, "/extract"), { method: "POST", body: form });

  it("extracts from pasted text", async () => {
    const res = await postJson({
      text: "Company: Acme Labs\nRole: Backend Developer\nMail hr@acme.com or jobs@acme.com",
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.jobPost.source, "text");
    assert.deepEqual(body.jobPost.emails, ["hr@acme.com", "jobs@acme.com"]);
    assert.equal(body.jobPost.primaryEmail, "hr@acme.com");
    assert.equal(body.jobPost.companyName, "Acme Labs");
    assert.equal(body.jobPost.companyNameSource, "text");
    assert.equal(body.jobPost.jobRole, "Backend Developer");
    assert.match(body.jobPost.text, /Acme Labs/);
  });

  it("rejects an empty request", async () => {
    const res = await postJson({});
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "Please upload a job post image or paste its text");
  });

  it("rejects non-string text", async () => {
    const res = await postJson({ text: ["hr@acme.com"] });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "Text must be a string");
  });

  it("rejects text over 20,000 characters", async () => {
    const res = await postJson({ text: "a".repeat(20001) });
    assert.equal(res.status, 400);
  });

  it("rejects a text file claiming to be a PNG (signature check)", async () => {
    const form = new FormData();
    form.append("image", new Blob(["not really a png"], { type: "image/png" }), "post.png");
    const res = await postForm(form);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "Only PNG, JPG or WEBP images are allowed");
  });

  it("rejects a real JPEG sent as image/png (type mismatch)", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
    const form = new FormData();
    form.append("image", new Blob([jpeg], { type: "image/png" }), "post.png");
    const res = await postForm(form);
    assert.equal(res.status, 400);
  });

  it("rejects a non-image mimetype", async () => {
    const form = new FormData();
    form.append("image", new Blob(["%PDF-1.7"], { type: "application/pdf" }), "post.pdf");
    const res = await postForm(form);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "Only PNG, JPG or WEBP images are allowed");
  });

  it("rejects images over 5 MB", async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(big);
    const form = new FormData();
    form.append("image", new Blob([big], { type: "image/png" }), "big.png");
    const res = await postForm(form);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "File too large. Maximum size is 5 MB");
  });

  it("rejects a PNG declaring huge dimensions (decompression bomb) before OCR", async () => {
    const header = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header);
    header.writeUInt32BE(13, 8);
    header.write("IHDR", 12, "latin1");
    header.writeUInt32BE(20000, 16);
    header.writeUInt32BE(20000, 20);

    const form = new FormData();
    form.append("image", new Blob([header], { type: "image/png" }), "bomb.png");
    const res = await postForm(form);
    assert.equal(res.status, 400);
    assert.equal(
      (await res.json()).message,
      "Image dimensions too large. Maximum is 16 megapixels"
    );
  });

  it("rejects a PNG signature followed by junk before OCR", async () => {
    const junk = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from("garbage garbage garbage"),
    ]);
    const form = new FormData();
    form.append("image", new Blob([junk], { type: "image/png" }), "junk.png");
    const res = await postForm(form);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, "The image could not be read");
  });

  it("rejects extra multipart parts", async () => {
    const form = new FormData();
    form.append("text", "hr@acme.com");
    const res = await postForm(form);
    assert.equal(res.status, 400);
  });
});
