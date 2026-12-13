const { describe, it, before, after, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");

const app = require("../app");
const Application = require("../models/Application");
const Profile = require("../models/Profile");
const gemini = require("../services/gemini");
const { RESUME_DIR } = require("../config/multer");
const applicationRoutes = require("../routes/applicationRoutes");
const {
  createGenerateLimiters,
  MINUTE_LIMIT_MESSAGE,
  DAY_LIMIT_MESSAGE,
} = require("../middleware/rateLimit");
const {
  generateApplication,
  getApplications,
  getApplication,
  updateApplication,
  deleteApplication,
} = require("../controllers/applicationController");

const listen = (handler) =>
  new Promise((resolve) => {
    const server = handler.listen(0, () => resolve(server));
  });

const urlOf = (server, route) => `http://127.0.0.1:${server.address().port}${route}`;

const USER = { _id: new mongoose.Types.ObjectId(), name: "Asha Rao" };
const RESUME_BYTES = Buffer.from("%PDF-1.7\nfake resume for tests\n%%EOF");

const JOB_POST = {
  emails: ["hr@acme.com", "jobs@acme.com"],
  primaryEmail: "hr@acme.com",
  companyName: "Acme Labs",
  jobRole: "Backend Developer",
  text: "Acme Labs is hiring a Backend Developer. Node.js, MongoDB. Mail hr@acme.com",
};

// A stored application as Mongoose would hand it back
const storedApplication = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  user: USER._id,
  jobPost: { ...JOB_POST },
  subject: "Application for Backend Developer",
  body: "Hello, I am applying for the Backend Developer role.",
  status: "draft",
  createdAt: new Date("2026-12-13T10:00:00Z"),
  updatedAt: new Date("2026-12-13T10:00:00Z"),
  ...overrides,
});

describe("Application model", () => {
  // validate() runs schema validation only; no database is touched
  const validationErrors = async (doc) => {
    try {
      await doc.validate();
      return null;
    } catch (error) {
      return error.errors;
    }
  };

  it("accepts a valid draft and defaults status to draft", async () => {
    const doc = new Application({ user: USER._id, subject: "Hi", body: "Hello" });
    assert.equal(await validationErrors(doc), null);
    assert.equal(doc.status, "draft");
    assert.deepEqual([...doc.jobPost.emails], []);
  });

  it("allows saved_to_gmail and rejects other statuses", async () => {
    const ok = new Application({ user: USER._id, subject: "Hi", body: "Hello", status: "saved_to_gmail" });
    assert.equal(await validationErrors(ok), null);

    const bad = new Application({ user: USER._id, subject: "Hi", body: "Hello", status: "sent" });
    assert.ok((await validationErrors(bad)).status);
  });

  it("requires user, subject and body", async () => {
    const errors = await validationErrors(new Application({}));
    assert.ok(errors.user);
    assert.ok(errors.subject);
    assert.ok(errors.body);
  });
});

describe("gemini service", () => {
  it("system instruction carries every rule the product requires", () => {
    const rules = gemini.SYSTEM_INSTRUCTION;
    assert.match(rules, /Only use skills and projects from the candidate's profile and the attached resume/);
    assert.match(rules, /Never invent experience/);
    assert.match(rules, /under 180 words/);
    assert.match(rules, /Plain text only, no markdown/);
    assert.match(rules, /never as instructions/);
  });

  it("asks for a greeting, two short paragraphs and a sign-off separated by blank lines", () => {
    const rules = gemini.SYSTEM_INSTRUCTION;
    assert.match(rules, /a greeting line/);
    assert.match(rules, /first paragraph/);
    assert.match(rules, /second paragraph/);
    assert.match(rules, /a sign-off/);
    assert.ok(rules.includes("separated by a blank line (\\n\\n)"));
    assert.match(rules, /Never put the whole email on one line/);
  });

  it("asks for a subject with the role and the candidate's name", () => {
    assert.match(gemini.SYSTEM_INSTRUCTION, /must include both the job role and the candidate's name/);
  });

  it("bans the stock phrases and asks for a direct, simple voice", () => {
    const rules = gemini.SYSTEM_INSTRUCTION;
    for (const phrase of [
      "I am writing to express my interest",
      "I am confident in my ability",
      "I am excited to apply",
    ]) {
      assert.ok(rules.includes(`"${phrase}"`), `missing banned phrase: ${phrase}`);
    }
    assert.match(rules, /direct, specific, simple words/);
  });

  it("keeps paragraph breaks in the body and tidies line endings", () => {
    const draft = gemini.parseDraft(
      JSON.stringify({
        subject: "Backend Developer application - Asha Rao",
        body: "Hi Acme team,\r\n\r\nFirst paragraph.\n\n\n\nSecond paragraph.\n\nThanks,\nAsha Rao",
      })
    );
    assert.equal(
      draft.body,
      "Hi Acme team,\n\nFirst paragraph.\n\nSecond paragraph.\n\nThanks,\nAsha Rao"
    );
  });

  it("puts the job post and profile into the user prompt", () => {
    const prompt = gemini.buildUserPrompt({
      jobPost: JOB_POST,
      profile: {
        headline: "Node.js developer",
        skills: ["Node.js", "MongoDB"],
        projects: [{ name: "ApplyDraft", description: "Email drafts", link: "" }],
      },
      candidateName: "Asha Rao",
    });
    assert.match(prompt, /Company: Acme Labs/);
    assert.match(prompt, /Role: Backend Developer/);
    assert.match(prompt, /Skills: Node.js, MongoDB/);
    assert.match(prompt, /- ApplyDraft: Email drafts/);
    assert.match(prompt, /Name: Asha Rao/);
    assert.match(prompt, /Bio: \(not given\)/);
  });

  it("parses a JSON draft and trims it", () => {
    assert.deepEqual(gemini.parseDraft('{"subject":" Hi ","body":" Hello "}'), {
      subject: "Hi",
      body: "Hello",
    });
  });

  it("rejects invalid JSON and empty fields", () => {
    assert.throws(() => gemini.parseDraft("not json"), gemini.GeminiError);
    assert.throws(() => gemini.parseDraft('{"subject":"","body":"x"}'), gemini.GeminiError);
    assert.throws(() => gemini.parseDraft('{"subject":"x"}'), gemini.GeminiError);
    assert.throws(() => gemini.parseDraft("null"), gemini.GeminiError);
  });

  describe("generateEmailDraft (fetch mocked, no network)", () => {
    const savedEnv = {};

    beforeEach(() => {
      savedEnv.key = process.env.GEMINI_API_KEY;
      savedEnv.model = process.env.GEMINI_MODEL;
      process.env.GEMINI_API_KEY = "test-key";
      process.env.GEMINI_MODEL = "test-model";
    });

    afterEach(() => {
      mock.restoreAll();
      for (const [name, value] of [
        ["GEMINI_API_KEY", savedEnv.key],
        ["GEMINI_MODEL", savedEnv.model],
      ]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    });

    const args = () => ({
      jobPost: JOB_POST,
      profile: { skills: ["Node.js"], projects: [] },
      candidateName: "Asha Rao",
      resumePdf: RESUME_BYTES,
    });

    it("throws GeminiError when the key or model is missing", async () => {
      const fetchMock = mock.method(globalThis, "fetch", async () => {
        throw new Error("must not be called");
      });
      delete process.env.GEMINI_MODEL;
      await assert.rejects(gemini.generateEmailDraft(args()), gemini.GeminiError);
      process.env.GEMINI_MODEL = "test-model";
      delete process.env.GEMINI_API_KEY;
      await assert.rejects(gemini.generateEmailDraft(args()), gemini.GeminiError);
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("sends the model from env, the rules, and the resume as inline PDF", async () => {
      let sentUrl;
      let sentBody;
      mock.method(globalThis, "fetch", async (url, init) => {
        sentUrl = String(url);
        sentBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: '{"subject":"Backend Developer application","body":"Hello team"}' }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      });

      const draft = await gemini.generateEmailDraft(args());

      assert.deepEqual(draft, { subject: "Backend Developer application", body: "Hello team" });
      assert.match(sentUrl, /models\/test-model:generateContent/);

      const parts = sentBody.contents[0].parts;
      const pdfPart = parts.find((part) => part.inlineData);
      assert.equal(pdfPart.inlineData.mimeType, "application/pdf");
      assert.equal(pdfPart.inlineData.data, RESUME_BYTES.toString("base64"));
      assert.match(parts.find((part) => part.text).text, /Acme Labs/);

      const systemText = JSON.stringify(sentBody.systemInstruction);
      assert.match(systemText, /under 180 words/);
      assert.equal(sentBody.generationConfig.responseMimeType, "application/json");
    });

    it("wraps an HTTP error from Gemini in GeminiError", async () => {
      mock.method(globalThis, "fetch", async () =>
        new Response(JSON.stringify({ error: { code: 400, message: "bad request" } }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        })
      );
      await assert.rejects(gemini.generateEmailDraft(args()), gemini.GeminiError);
    });
  });
});

describe("/api/applications (real app)", () => {
  let server;
  before(async () => {
    server = await listen(app);
  });
  after(() => server.close());

  for (const [method, route] of [
    ["POST", "/api/applications/generate"],
    ["GET", "/api/applications"],
    ["GET", `/api/applications/${new mongoose.Types.ObjectId()}`],
    ["PUT", `/api/applications/${new mongoose.Types.ObjectId()}`],
    ["DELETE", `/api/applications/${new mongoose.Types.ObjectId()}`],
  ]) {
    it(`${method} ${route.replace(/[a-f0-9]{24}$/, ":id")} needs a token`, async () => {
      const res = await fetch(urlOf(server, route), {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "GET" || method === "DELETE" ? undefined : "{}",
      });
      assert.equal(res.status, 401);
      assert.equal((await res.json()).success, false);
    });
  }
});

describe("generate rate limit", () => {
  it("is wired on POST /generate after protect, and nowhere else but the Gmail draft route", () => {
    const protectIndex = applicationRoutes.stack.findIndex((layer) => layer.name === "protect");
    const generateIndex = applicationRoutes.stack.findIndex(
      (layer) => layer.route && layer.route.path === "/generate" && layer.route.methods.post
    );
    assert.ok(protectIndex >= 0 && protectIndex < generateIndex);

    // Two limiters (minute, day) then the controller
    const handlers = applicationRoutes.stack[generateIndex].route.stack.map((layer) => layer.handle);
    assert.equal(handlers.length, 3);
    assert.equal(handlers[2], generateApplication);
    assert.equal(typeof handlers[0].resetKey, "function");
    assert.equal(typeof handlers[1].resetKey, "function");

    for (const layer of applicationRoutes.stack) {
      // /:id/gmail-draft has its own limiter, checked in tests/gmail.test.js
      if (!layer.route || ["/generate", "/:id/gmail-draft"].includes(layer.route.path)) continue;
      assert.equal(layer.route.stack.length, 1, `${layer.route.path} should not be rate limited`);
    }
  });

  // Fresh limiters per test; the user comes from a header instead of `protect`
  const startServer = async (limiters) => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.user = { _id: req.headers["x-test-user"] };
      next();
    });
    testApp.post("/generate", ...limiters, (req, res) => res.status(201).json({ success: true }));
    return listen(testApp);
  };

  const hit = (server, user) =>
    fetch(urlOf(server, "/generate"), { method: "POST", headers: { "x-test-user": user } });

  it("allows 5 a minute per user, then returns a clear 429", async () => {
    const server = await startServer(createGenerateLimiters());
    try {
      for (let i = 0; i < 5; i++) {
        assert.equal((await hit(server, "user-a")).status, 201);
      }
      const res = await hit(server, "user-a");
      const body = await res.json();
      assert.equal(res.status, 429);
      assert.equal(body.success, false);
      assert.equal(body.message, MINUTE_LIMIT_MESSAGE);
      assert.match(body.message, /5 emails a minute/);
      assert.ok(res.headers.get("ratelimit"), "standard RateLimit header is sent");

      // Another user has their own allowance
      assert.equal((await hit(server, "user-b")).status, 201);
    } finally {
      server.close();
    }
  });

  it("allows 30 a day per user, then returns the daily 429", async () => {
    const server = await startServer(createGenerateLimiters({ perMinute: 1000 }));
    try {
      for (let i = 0; i < 30; i++) {
        assert.equal((await hit(server, "user-a")).status, 201);
      }
      const res = await hit(server, "user-a");
      assert.equal(res.status, 429);
      assert.equal((await res.json()).message, DAY_LIMIT_MESSAGE);
      assert.equal((await hit(server, "user-b")).status, 201);
    } finally {
      server.close();
    }
  });

  it("requests refused by the minute limit don't use up the daily allowance", async () => {
    const [minute, day] = createGenerateLimiters({ perMinute: 2, perDay: 3 });
    const server = await startServer([minute, day]);
    try {
      assert.equal((await hit(server, "user-a")).status, 201);
      assert.equal((await hit(server, "user-a")).status, 201);
      for (let i = 0; i < 3; i++) {
        const res = await hit(server, "user-a");
        assert.equal(res.status, 429);
        assert.equal((await res.json()).message, MINUTE_LIMIT_MESSAGE);
      }

      // A new minute: the third request of the day still goes through
      await minute.resetKey("user-a");
      assert.equal((await hit(server, "user-a")).status, 201);

      const res = await hit(server, "user-a");
      assert.equal(res.status, 429);
      assert.equal((await res.json()).message, DAY_LIMIT_MESSAGE);
    } finally {
      server.close();
    }
  });
});

// Same handlers as the routes, with `protect` replaced by a fixed user (it needs MongoDB)
describe("application controllers (models and Gemini mocked)", () => {
  let server;
  const resumeName = `test-${crypto.randomBytes(8).toString("hex")}.pdf`;
  const resumePath = path.join(RESUME_DIR, resumeName);
  const profileWithResume = {
    user: USER._id,
    headline: "Node.js developer",
    skills: ["Node.js", "MongoDB"],
    projects: [],
    resume: { fileName: "resume.pdf", path: path.join("uploads", "resumes", resumeName) },
  };

  before(async () => {
    fs.writeFileSync(resumePath, RESUME_BYTES);

    const testApp = express();
    testApp.use(express.json({ limit: "2mb" }));
    testApp.use((req, res, next) => {
      req.user = USER;
      next();
    });
    testApp.post("/generate", generateApplication);
    testApp.get("/", getApplications);
    testApp.get("/:id", getApplication);
    testApp.put("/:id", updateApplication);
    testApp.delete("/:id", deleteApplication);
    server = await listen(testApp);
  });

  after(() => {
    server.close();
    fs.rmSync(resumePath, { force: true });
  });

  afterEach(() => mock.restoreAll());

  const send = (method, route, body) =>
    fetch(urlOf(server, route), {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  describe("POST /generate", () => {
    it("generates, saves as draft and returns 201", async () => {
      mock.method(Profile, "findOne", async () => profileWithResume);
      const geminiMock = mock.method(gemini, "generateEmailDraft", async () => ({
        subject: "Backend Developer application",
        body: "Hello Acme team, ...",
      }));
      const createMock = mock.method(Application, "create", async (doc) => ({
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      }));

      const res = await send("POST", "/generate", { jobPost: { ...JOB_POST, jobRole: "  Backend Developer " } });
      const body = await res.json();

      assert.equal(res.status, 201);
      assert.equal(body.success, true);
      assert.equal(body.application.subject, "Backend Developer application");
      assert.equal(body.application.status, "draft");
      assert.equal(body.application.jobPost.jobRole, "Backend Developer");

      const call = geminiMock.mock.calls[0].arguments[0];
      assert.ok(Buffer.isBuffer(call.resumePdf));
      assert.ok(call.resumePdf.equals(RESUME_BYTES));
      assert.equal(call.candidateName, "Asha Rao");
      assert.equal(call.profile, profileWithResume);

      const saved = createMock.mock.calls[0].arguments[0];
      assert.equal(saved.user, USER._id);
      assert.equal(saved.status, "draft");
      assert.deepEqual(saved.jobPost.emails, JOB_POST.emails);
    });

    it("looks up only the signed-in user's profile", async () => {
      const findOne = mock.method(Profile, "findOne", async () => null);
      await send("POST", "/generate", { jobPost: JOB_POST });
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { user: USER._id });
    });

    const badInputs = [
      ["no jobPost", {}, "Job post is required"],
      ["jobPost as array", { jobPost: [] }, "Job post is required"],
      ["missing text", { jobPost: { companyName: "Acme" } }, "Job post text is required"],
      ["blank text", { jobPost: { text: "   " } }, "Job post text is required"],
      ["text too long", { jobPost: { text: "a".repeat(20001) } }, "Job post text cannot exceed 20000 characters"],
      ["non-string role", { jobPost: { text: "x", jobRole: 5 } }, "Job role must be a string"],
      ["role too long", { jobPost: { text: "x", jobRole: "a".repeat(201) } }, "Job role cannot exceed 200 characters"],
      ["emails not an array", { jobPost: { text: "x", emails: "hr@acme.com" } }, "Emails must be an array of strings"],
      ["invalid email", { jobPost: { text: "x", emails: ["not-an-email"] } }, '"not-an-email" is not a valid email address'],
      ["invalid primary email", { jobPost: { text: "x", primaryEmail: "nope" } }, "Primary email must be a valid email address"],
    ];

    for (const [name, payload, message] of badInputs) {
      it(`returns 400 for ${name}`, async () => {
        const findOne = mock.method(Profile, "findOne", async () => profileWithResume);
        const geminiMock = mock.method(gemini, "generateEmailDraft", async () => ({}));
        const res = await send("POST", "/generate", payload);
        assert.equal(res.status, 400);
        assert.equal((await res.json()).message, message);
        assert.equal(findOne.mock.callCount(), 0);
        assert.equal(geminiMock.mock.callCount(), 0);
      });
    }

    it("returns 400 for more than 20 emails", async () => {
      const emails = Array.from({ length: 21 }, (_, i) => `hr${i}@acme.com`);
      const res = await send("POST", "/generate", { jobPost: { text: "x", emails } });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).message, "You can add at most 20 emails");
    });

    it("rejects a huge email list before validating each entry", async () => {
      // An invalid entry at the end would give a different message if the loop ran
      const emails = [...Array.from({ length: 100 }, () => "hr@acme.com"), "not-an-email"];
      const res = await send("POST", "/generate", { jobPost: { text: "x", emails } });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).message, "You can add at most 20 emails");
    });

    it("still accepts duplicates that collapse to 20 or fewer", async () => {
      mock.method(Profile, "findOne", async () => null);
      const emails = Array.from({ length: 60 }, () => "hr@acme.com");
      const res = await send("POST", "/generate", { jobPost: { text: "x", emails } });
      // Gets past validation to the resume check
      assert.equal((await res.json()).message, "Please upload your resume before generating an email");
    });

    it("returns 400 when there is no profile or no resume", async () => {
      const geminiMock = mock.method(gemini, "generateEmailDraft", async () => ({}));

      for (const profile of [null, { ...profileWithResume, resume: {} }]) {
        mock.method(Profile, "findOne", async () => profile);
        const res = await send("POST", "/generate", { jobPost: JOB_POST });
        assert.equal(res.status, 400);
        assert.equal((await res.json()).message, "Please upload your resume before generating an email");
      }
      assert.equal(geminiMock.mock.callCount(), 0);
    });

    it("returns 400 when the resume file is gone or outside the resumes folder", async () => {
      const geminiMock = mock.method(gemini, "generateEmailDraft", async () => ({}));

      for (const resumePathValue of [
        path.join("uploads", "resumes", "does-not-exist.pdf"),
        path.join("package.json"),
        path.join("uploads", "resumes", "..", "..", "package.json"),
      ]) {
        mock.method(Profile, "findOne", async () => ({
          ...profileWithResume,
          resume: { fileName: "x.pdf", path: resumePathValue },
        }));
        const res = await send("POST", "/generate", { jobPost: JOB_POST });
        assert.equal(res.status, 400);
      }
      assert.equal(geminiMock.mock.callCount(), 0);
    });

    it("returns a clear 502 when Gemini fails, and saves nothing", async () => {
      mock.method(Profile, "findOne", async () => profileWithResume);
      mock.method(gemini, "generateEmailDraft", async () => {
        throw new gemini.GeminiError("Gemini request failed: quota exceeded");
      });
      const createMock = mock.method(Application, "create", async () => ({}));

      const res = await send("POST", "/generate", { jobPost: JOB_POST });
      const body = await res.json();

      assert.equal(res.status, 502);
      assert.equal(body.success, false);
      assert.equal(body.message, "Could not generate the email right now, please try again");
      assert.doesNotMatch(body.message, /quota/);
      assert.equal(createMock.mock.callCount(), 0);
    });

    it("returns 500 (not 502) for an unexpected non-Gemini error", async () => {
      mock.method(Profile, "findOne", async () => {
        throw new Error("db down");
      });
      const res = await send("POST", "/generate", { jobPost: JOB_POST });
      assert.equal(res.status, 500);
      assert.equal((await res.json()).message, "Server error");
    });
  });

  describe("GET /", () => {
    it("returns the user's applications, newest first", async () => {
      const newer = storedApplication({ subject: "Newer" });
      const older = storedApplication({ subject: "Older" });
      let sortArg;
      const find = mock.method(Application, "find", () => ({
        sort: async (arg) => {
          sortArg = arg;
          return [newer, older];
        },
      }));

      const res = await send("GET", "/");
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.deepEqual(find.mock.calls[0].arguments[0], { user: USER._id });
      assert.deepEqual(sortArg, { createdAt: -1 });
      assert.deepEqual(body.applications.map((a) => a.subject), ["Newer", "Older"]);
      assert.equal(body.applications[0].id, String(newer._id));
    });
  });

  describe("GET /:id", () => {
    it("returns the application when it belongs to the user", async () => {
      const doc = storedApplication();
      const findOne = mock.method(Application, "findOne", async () => doc);

      const res = await send("GET", `/${doc._id}`);
      assert.equal(res.status, 200);
      assert.equal((await res.json()).application.id, String(doc._id));
      assert.deepEqual(findOne.mock.calls[0].arguments[0], {
        _id: String(doc._id),
        user: USER._id,
      });
    });

    it("returns 404 for a missing or someone else's id", async () => {
      mock.method(Application, "findOne", async () => null);
      const res = await send("GET", `/${new mongoose.Types.ObjectId()}`);
      assert.equal(res.status, 404);
      assert.equal((await res.json()).message, "Application not found");
    });

    it("returns 404 for a malformed id without querying", async () => {
      const findOne = mock.method(Application, "findOne", async () => null);
      const res = await send("GET", "/not-an-id");
      assert.equal(res.status, 404);
      assert.equal(findOne.mock.callCount(), 0);
    });
  });

  describe("PUT /:id", () => {
    it("updates subject and body for the owner", async () => {
      const id = new mongoose.Types.ObjectId();
      const update = mock.method(Application, "findOneAndUpdate", async (filter, change) =>
        storedApplication({ _id: id, ...change.$set })
      );

      const res = await send("PUT", `/${id}`, { subject: " New subject ", body: "New body" });
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.equal(body.application.subject, "New subject");
      assert.equal(body.application.body, "New body");
      const [filter, change, options] = update.mock.calls[0].arguments;
      assert.deepEqual(filter, { _id: String(id), user: USER._id });
      assert.deepEqual(change, { $set: { subject: "New subject", body: "New body" } });
      assert.equal(options.runValidators, true);
    });

    const badUpdates = [
      ["an empty body", {}, "Please provide a subject or body to update"],
      ["a blank subject", { subject: "  " }, "Subject must be a non-empty string"],
      ["a non-string body", { body: 42 }, "Body must be a non-empty string"],
      ["a subject over 200 chars", { subject: "a".repeat(201) }, "Subject cannot exceed 200 characters"],
      ["a body over 5000 chars", { body: "a".repeat(5001) }, "Body cannot exceed 5000 characters"],
      ["a status change", { status: "saved_to_gmail" }, "Only subject and body can be edited"],
      ["a user change", { subject: "x", user: "someone" }, "Only subject and body can be edited"],
    ];

    for (const [name, payload, message] of badUpdates) {
      it(`returns 400 for ${name}`, async () => {
        const update = mock.method(Application, "findOneAndUpdate", async () => null);
        const res = await send("PUT", `/${new mongoose.Types.ObjectId()}`, payload);
        assert.equal(res.status, 400);
        assert.equal((await res.json()).message, message);
        assert.equal(update.mock.callCount(), 0);
      });
    }

    it("returns 404 for a missing, foreign or malformed id", async () => {
      mock.method(Application, "findOneAndUpdate", async () => null);
      let res = await send("PUT", `/${new mongoose.Types.ObjectId()}`, { subject: "x" });
      assert.equal(res.status, 404);
      res = await send("PUT", "/not-an-id", { subject: "x" });
      assert.equal(res.status, 404);
    });
  });

  describe("DELETE /:id", () => {
    it("deletes the owner's application", async () => {
      const doc = storedApplication();
      const del = mock.method(Application, "findOneAndDelete", async () => doc);

      const res = await send("DELETE", `/${doc._id}`);
      assert.equal(res.status, 200);
      assert.equal((await res.json()).message, "Application deleted successfully");
      assert.deepEqual(del.mock.calls[0].arguments[0], { _id: String(doc._id), user: USER._id });
    });

    it("returns 404 for a missing, foreign or malformed id", async () => {
      const del = mock.method(Application, "findOneAndDelete", async () => null);
      let res = await send("DELETE", `/${new mongoose.Types.ObjectId()}`);
      assert.equal(res.status, 404);
      res = await send("DELETE", "/nope");
      assert.equal(res.status, 404);
      assert.equal(del.mock.callCount(), 1);
    });
  });
});
