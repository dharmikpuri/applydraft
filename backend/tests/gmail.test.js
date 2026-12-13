const { describe, it, before, after, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const app = require("../app");
const User = require("../models/User");
const Application = require("../models/Application");
const Profile = require("../models/Profile");
const gmail = require("../services/gmail");
const tokenCrypto = require("../utils/tokenCrypto");
const { RESUME_DIR } = require("../config/multer");
const applicationRoutes = require("../routes/applicationRoutes");
const { createGmailDraftLimiter, GMAIL_DRAFT_LIMIT_MESSAGE } = require("../middleware/rateLimit");
const {
  connectGmail,
  getGmailStatus,
  disconnectGmail,
  createState,
  readState,
} = require("../controllers/gmailController");
const { createGmailDraft } = require("../controllers/applicationController");

// The controllers call the global fetch (mocked below); the tests talk to their servers with the real one
const realFetch = globalThis.fetch;

const listen = (handler) =>
  new Promise((resolve) => {
    const server = handler.listen(0, () => resolve(server));
  });

const urlOf = (server, route) => `http://127.0.0.1:${server.address().port}${route}`;

const USER = { _id: new mongoose.Types.ObjectId(), name: "Asha Rao" };
const RESUME_BYTES = Buffer.from("%PDF-1.7\nfake resume for tests\n%%EOF");
const REFRESH_TOKEN = "1//refresh-token-SECRET-value";
const ACCESS_TOKEN = "ya29.access-token-SECRET-value";
const TEST_KEY = crypto.randomBytes(32).toString("hex");

const TEST_ENV = {
  GOOGLE_CLIENT_ID: "client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:5000/api/gmail/callback",
  TOKEN_ENCRYPTION_KEY: TEST_KEY,
  JWT_SECRET: "test-jwt-secret",
  CLIENT_URL: "http://app.test/",
};

// Every test in this file runs with known config, restored afterwards
const savedEnv = {};
before(() => {
  for (const [name, value] of Object.entries(TEST_ENV)) {
    savedEnv[name] = process.env[name];
    process.env[name] = value;
  }
});
after(() => {
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const jsonResponse = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Fake Google: routes by URL, records every call with its parsed body
const fakeGoogle = (handlers) => {
  const calls = [];
  const fetchMock = mock.method(globalThis, "fetch", async (url, init = {}) => {
    const target = String(url);
    const isJson = (init.headers || {})["Content-Type"] === "application/json";
    const body = isJson
      ? JSON.parse(init.body)
      : Object.fromEntries(new URLSearchParams(init.body || ""));
    calls.push({ url: target, init, body });

    for (const [prefix, handler] of Object.entries(handlers)) {
      if (target.startsWith(prefix)) return handler(body, init);
    }
    throw new Error(`unexpected fetch to ${target}`);
  });
  return { calls, fetchMock };
};

const tokenOk = (body) =>
  body.grant_type === "authorization_code"
    ? jsonResponse(200, {
        access_token: ACCESS_TOKEN,
        refresh_token: REFRESH_TOKEN,
        scope: gmail.GMAIL_SCOPE,
        token_type: "Bearer",
      })
    : jsonResponse(200, { access_token: ACCESS_TOKEN, scope: gmail.GMAIL_SCOPE });

// A User document as `findById(...).select("+gmail.refreshToken")` returns it
const mockUserWithToken = (refreshToken = REFRESH_TOKEN, connectedAt = new Date("2026-12-13T10:00:00Z")) => {
  const selectArgs = [];
  const findById = mock.method(User, "findById", () => ({
    select: async (fields) => {
      selectArgs.push(fields);
      return refreshToken === null
        ? { _id: USER._id, gmail: {} }
        : { _id: USER._id, gmail: { refreshToken: tokenCrypto.encrypt(refreshToken, String(USER._id)), connectedAt } };
    },
  }));
  return { findById, selectArgs };
};

// ─── MIME helpers ─────────────────────────────────────────────
const splitMime = (mime) => {
  const end = mime.indexOf("\r\n\r\n");
  return { headers: mime.slice(0, end), rest: mime.slice(end + 4) };
};

const unfold = (headers) => headers.replace(/\r\n[ \t]/g, " ");

const decodeEncodedWords = (value) =>
  value
    .split(" ")
    .map((word) => {
      const match = /^=\?UTF-8\?B\?([A-Za-z0-9+/=]*)\?=$/.exec(word);
      return match ? Buffer.from(match[1], "base64").toString("utf8") : word;
    })
    .join("");

const headerValue = (headers, name) => {
  const line = unfold(headers)
    .split("\r\n")
    .find((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`));
  return line ? line.slice(name.length + 1).trim() : undefined;
};

const mimeParts = (mime) => {
  const boundary = /boundary="([^"]+)"/.exec(mime)[1];
  return mime
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) => {
      const { headers, rest } = splitMime(part.replace(/^\r\n/, ""));
      return { headers, content: Buffer.from(rest.replace(/\s+/g, ""), "base64") };
    });
};

// ─── tokenCrypto ──────────────────────────────────────────────
describe("tokenCrypto (AES-256-GCM)", () => {
  afterEach(() => {
    process.env.TOKEN_ENCRYPTION_KEY = TEST_KEY;
  });

  const OWNER = String(USER._id);

  it("round-trips and never stores the plain token", () => {
    const stored = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    assert.equal(stored.split(":").length, 3);
    assert.ok(!stored.includes(REFRESH_TOKEN));
    assert.equal(tokenCrypto.decrypt(stored, OWNER), REFRESH_TOKEN);
  });

  it("uses a fresh IV, so the same token encrypts differently", () => {
    const a = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    const b = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    assert.notEqual(a, b);
    assert.notEqual(a.split(":")[0], b.split(":")[0]);
  });

  it("is bound to its owner: a value copied to another user won't decrypt", () => {
    const stored = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    assert.throws(() => tokenCrypto.decrypt(stored, String(new mongoose.Types.ObjectId())), tokenCrypto.TokenCryptoError);
  });

  it("requires an owner context", () => {
    assert.throws(() => tokenCrypto.encrypt(REFRESH_TOKEN), tokenCrypto.TokenCryptoError);
    assert.throws(() => tokenCrypto.encrypt(REFRESH_TOKEN, ""), tokenCrypto.TokenCryptoError);
    const stored = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    assert.throws(() => tokenCrypto.decrypt(stored), tokenCrypto.TokenCryptoError);
  });

  it("rejects a tampered ciphertext or auth tag", () => {
    const [iv, tag, data] = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER).split(":");
    const flip = (b64) => {
      const buf = Buffer.from(b64, "base64");
      buf[0] ^= 0x01;
      return buf.toString("base64");
    };
    assert.throws(() => tokenCrypto.decrypt([iv, tag, flip(data)].join(":"), OWNER), tokenCrypto.TokenCryptoError);
    assert.throws(() => tokenCrypto.decrypt([iv, flip(tag), data].join(":"), OWNER), tokenCrypto.TokenCryptoError);
    assert.throws(() => tokenCrypto.decrypt("not-encrypted", OWNER), tokenCrypto.TokenCryptoError);
    assert.throws(() => tokenCrypto.decrypt(undefined, OWNER), tokenCrypto.TokenCryptoError);
  });

  it("cannot decrypt with a different key", () => {
    const stored = tokenCrypto.encrypt(REFRESH_TOKEN, OWNER);
    process.env.TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
    assert.throws(() => tokenCrypto.decrypt(stored, OWNER), tokenCrypto.TokenCryptoError);
  });

  it("refuses a missing or malformed key", () => {
    for (const bad of ["", "abc", "z".repeat(64), "a".repeat(63)]) {
      process.env.TOKEN_ENCRYPTION_KEY = bad;
      assert.equal(tokenCrypto.isKeyConfigured(), false);
      assert.throws(() => tokenCrypto.encrypt("x", OWNER), tokenCrypto.TokenCryptoError);
    }
    delete process.env.TOKEN_ENCRYPTION_KEY;
    assert.throws(() => tokenCrypto.encrypt("x", OWNER), tokenCrypto.TokenCryptoError);
  });
});

// ─── gmail service ────────────────────────────────────────────
describe("gmail service (fetch mocked, no network)", () => {
  afterEach(() => mock.restoreAll());

  it("consent URL asks only for gmail.compose, offline, with consent and the state", () => {
    const url = new URL(gmail.buildConsentUrl("the-state"));
    assert.equal(`${url.origin}${url.pathname}`, gmail.AUTH_URL);
    assert.equal(url.searchParams.get("scope"), "https://www.googleapis.com/auth/gmail.compose");
    assert.equal(url.searchParams.get("access_type"), "offline");
    assert.equal(url.searchParams.get("prompt"), "consent");
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("state"), "the-state");
    assert.equal(url.searchParams.get("client_id"), TEST_ENV.GOOGLE_CLIENT_ID);
    assert.equal(url.searchParams.get("redirect_uri"), TEST_ENV.GOOGLE_REDIRECT_URI);
    assert.equal(url.searchParams.has("client_secret"), false);
  });

  it("isConfigured needs all three Google variables", () => {
    assert.equal(gmail.isConfigured(), true);
    const saved = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_SECRET;
    try {
      assert.equal(gmail.isConfigured(), false);
    } finally {
      process.env.GOOGLE_CLIENT_SECRET = saved;
    }
  });

  it("exchangeCode posts the code and returns the refresh token", async () => {
    const { calls } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
    assert.equal(await gmail.exchangeCode("auth-code"), REFRESH_TOKEN);
    assert.equal(calls[0].init.method, "POST");
    assert.deepEqual(calls[0].body, {
      code: "auth-code",
      client_id: TEST_ENV.GOOGLE_CLIENT_ID,
      client_secret: TEST_ENV.GOOGLE_CLIENT_SECRET,
      redirect_uri: TEST_ENV.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    });
  });

  it("exchangeCode fails without a refresh token or without the gmail.compose scope", async () => {
    fakeGoogle({ [gmail.TOKEN_URL]: () => jsonResponse(200, { access_token: "a", scope: gmail.GMAIL_SCOPE }) });
    await assert.rejects(gmail.exchangeCode("c"), gmail.GmailError);
    mock.restoreAll();

    fakeGoogle({
      [gmail.TOKEN_URL]: () =>
        jsonResponse(200, { access_token: "a", refresh_token: "r", scope: "openid email" }),
    });
    await assert.rejects(gmail.exchangeCode("c"), /not granted/);
  });

  it("marks invalid_grant and keeps token values out of the error", async () => {
    fakeGoogle({
      [gmail.TOKEN_URL]: () =>
        jsonResponse(400, { error: "invalid_grant", error_description: "Token has been revoked." }),
    });
    await assert.rejects(gmail.getAccessToken(REFRESH_TOKEN), (error) => {
      assert.ok(error instanceof gmail.GmailError);
      assert.equal(error.invalidGrant, true);
      assert.equal(error.status, 400);
      assert.ok(!error.message.includes(REFRESH_TOKEN));
      return true;
    });
  });

  it("wraps network failures and other HTTP errors without invalidGrant", async () => {
    fakeGoogle({
      [gmail.TOKEN_URL]: () => {
        throw new TypeError("fetch failed");
      },
    });
    await assert.rejects(gmail.getAccessToken("r"), (error) => error instanceof gmail.GmailError && !error.invalidGrant);
    mock.restoreAll();

    fakeGoogle({ [gmail.DRAFTS_URL]: () => jsonResponse(500, { error: { code: 500 } }) });
    await assert.rejects(gmail.createDraft("a", "mime"), (error) => error.status === 500 && !error.invalidGrant);
  });

  it("revokeToken posts the token to the revoke endpoint", async () => {
    const { calls } = fakeGoogle({ [gmail.REVOKE_URL]: () => jsonResponse(200, {}) });
    await gmail.revokeToken(REFRESH_TOKEN);
    assert.equal(calls[0].url, gmail.REVOKE_URL);
    assert.deepEqual(calls[0].body, { token: REFRESH_TOKEN });
  });

  it("createDraft sends the access token and the message as base64url", async () => {
    const { calls } = fakeGoogle({ [gmail.DRAFTS_URL]: () => jsonResponse(200, { id: "r-123", message: { id: "m1" } }) });
    const mime = "To: hr@acme.com\r\nSubject: =?UTF-8?B?w6k/Pz8+?=\r\n\r\nhi";
    assert.equal(await gmail.createDraft(ACCESS_TOKEN, mime), "r-123");
    assert.equal(calls[0].init.headers.Authorization, `Bearer ${ACCESS_TOKEN}`);
    const raw = calls[0].body.message.raw;
    assert.match(raw, /^[A-Za-z0-9_-]+$/);
    assert.equal(Buffer.from(raw, "base64url").toString("utf8"), mime);
  });
});

describe("MIME message", () => {
  const build = (overrides = {}) =>
    gmail.buildMimeMessage({
      to: "hr@acme.com",
      subject: "Backend Developer application - Asha Rao",
      body: "Hi Acme team,\n\nFirst paragraph.\n\nThanks,\nAsha Rao",
      attachment: { fileName: "Asha Rao Resume.pdf", content: RESUME_BYTES },
      ...overrides,
    });

  it("has To, an encoded Subject, and a multipart/mixed body", () => {
    const { headers } = splitMime(build());
    assert.equal(headerValue(headers, "To"), "hr@acme.com");
    assert.equal(decodeEncodedWords(headerValue(headers, "Subject")), "Backend Developer application - Asha Rao");
    assert.equal(headerValue(headers, "MIME-Version"), "1.0");
    assert.match(headerValue(headers, "Content-Type"), /^multipart\/mixed; boundary="applydraft_[0-9a-f]{32}"$/);
  });

  it("carries the plain-text body (CRLF line endings) and the PDF attachment", () => {
    const [text, pdf] = mimeParts(build());
    assert.match(text.headers, /Content-Type: text\/plain; charset="UTF-8"/);
    assert.equal(text.content.toString("utf8"), "Hi Acme team,\r\n\r\nFirst paragraph.\r\n\r\nThanks,\r\nAsha Rao");

    assert.match(pdf.headers, /Content-Type: application\/pdf; name="Asha Rao Resume.pdf"/);
    assert.match(pdf.headers, /Content-Disposition: attachment; filename="Asha Rao Resume.pdf"/);
    assert.ok(pdf.content.equals(RESUME_BYTES));
  });

  it("keeps base64 lines at 76 characters", () => {
    const [, pdf] = mimeParts(build({ attachment: { fileName: "r.pdf", content: crypto.randomBytes(5000) } }));
    assert.ok(pdf.content.length === 5000);
    const mime = build({ attachment: { fileName: "r.pdf", content: crypto.randomBytes(5000) } });
    for (const line of mime.split("\r\n")) assert.ok(line.length <= 998);
    const lines = mime.split("\r\n").filter((line) => /^[A-Za-z0-9+/=]{20,}$/.test(line));
    assert.ok(lines.length > 10);
    assert.ok(lines.every((line) => line.length <= 76));
  });

  it("neutralises header injection in subject and recipient", () => {
    const mime = build({
      to: "hr@acme.com\r\nBcc: victim@evil.com",
      subject: "Hello\r\nBcc: attacker@evil.com\r\n\r\nInjected body",
    });
    const { headers } = splitMime(mime);
    const headerNames = unfold(headers).split("\r\n").map((line) => line.split(":")[0]);
    assert.deepEqual(headerNames, ["To", "Subject", "MIME-Version", "Content-Type"]);
    assert.ok(!/^Bcc:/im.test(headers));
    // The subject text survives, encoded, on a single logical header
    assert.equal(decodeEncodedWords(headerValue(headers, "Subject")), "Hello Bcc: attacker@evil.com Injected body");
  });

  it("encodes non-ASCII and long subjects as short encoded-words", () => {
    const subject = `Développeur Backend – Asha Rao ✓ ${"é".repeat(150)}`;
    const { headers } = splitMime(build({ subject }));
    assert.equal(decodeEncodedWords(headerValue(headers, "Subject")), subject);
    const words = headerValue(headers, "Subject").split(" ");
    assert.ok(words.length > 1);
    assert.ok(words.every((word) => word.length <= 75));
  });

  it("sanitises the attachment file name", () => {
    for (const [input, expected] of [
      ['../../evil"\r\nX: y.pdf', "....evilX y.pdf"],
      ["résumé.PDF", "rsum.pdf"],
      ["", "resume.pdf"],
      [undefined, "resume.pdf"],
      ['"";.pdf', "resume.pdf"],
    ]) {
      const [, pdf] = mimeParts(build({ attachment: { fileName: input, content: RESUME_BYTES } }));
      assert.match(pdf.headers, new RegExp(`filename="${expected.replace(/[.]/g, "\\.")}"`), `for ${JSON.stringify(input)}`);
    }
  });
});

// ─── OAuth state ──────────────────────────────────────────────
describe("OAuth state", () => {
  const userId = String(USER._id);

  const nh = (nonce) => crypto.createHash("sha256").update(nonce).digest("hex");

  it("round-trips the user id with the matching nonce", () => {
    const { state, nonce } = createState(USER._id);
    assert.equal(readState(state, nonce), userId);
  });

  it("is unique per call, carries only a hash of the nonce, and expires within 10 minutes", () => {
    const a = createState(USER._id);
    const b = createState(USER._id);
    assert.notEqual(a.state, b.state);
    assert.notEqual(a.nonce, b.nonce);
    assert.ok(!a.state.includes(a.nonce));
    const decoded = jwt.decode(a.state);
    assert.equal(decoded.aud, "gmail-oauth");
    assert.equal(decoded.sub, userId);
    assert.equal(decoded.nh, nh(a.nonce));
    assert.ok(decoded.exp - decoded.iat <= 600);
  });

  it("rejects a valid state without this browser's nonce (someone else's consent link)", () => {
    const attacker = createState(new mongoose.Types.ObjectId());
    const victim = createState(USER._id);
    assert.equal(readState(attacker.state, victim.nonce), null);
    assert.equal(readState(attacker.state, undefined), null);
    assert.equal(readState(attacker.state, ""), null);
    assert.equal(readState(attacker.state, "a".repeat(64)), null);
  });

  it("rejects expired, tampered, foreign and login tokens", () => {
    const secret = TEST_ENV.JWT_SECRET;
    const nonce = "n".repeat(64);
    const claims = { nh: nh(nonce) };
    const expired = jwt.sign(claims, secret, { audience: "gmail-oauth", subject: userId, expiresIn: -10 });
    const otherSecret = jwt.sign(claims, "other-secret", { audience: "gmail-oauth", subject: userId, expiresIn: "10m" });
    const loginToken = jwt.sign({ id: userId, ...claims }, secret, { expiresIn: "7d" });
    const loginWithSub = jwt.sign({ id: userId, ...claims }, secret, { subject: userId, expiresIn: "7d" });
    const badSub = jwt.sign(claims, secret, { audience: "gmail-oauth", subject: "not-an-id", expiresIn: "10m" });
    const noHash = jwt.sign({}, secret, { audience: "gmail-oauth", subject: userId, expiresIn: "10m" });
    const valid = jwt.sign(claims, secret, { audience: "gmail-oauth", subject: userId, expiresIn: "10m" });
    assert.equal(readState(valid, nonce), userId);
    const tampered = `${valid.slice(0, -2)}${valid.endsWith("AA") ? "BB" : "AA"}`;
    const noneAlg = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${Buffer.from(
      JSON.stringify({ aud: "gmail-oauth", sub: userId, nh: nh(nonce), exp: Math.floor(Date.now() / 1000) + 600 })
    ).toString("base64url")}.`;

    for (const state of [expired, otherSecret, loginToken, loginWithSub, badSub, noHash, tampered, noneAlg, "", undefined, ["a"], 5]) {
      assert.equal(readState(state, nonce), null, `accepted ${String(state).slice(0, 30)}`);
    }
  });
});

// ─── Routes on the real app ───────────────────────────────────
describe("/api/gmail (real app)", () => {
  let server;
  before(async () => {
    server = await listen(app);
  });
  after(() => server.close());
  afterEach(() => mock.restoreAll());

  for (const [method, route] of [
    ["GET", "/api/gmail/connect"],
    ["GET", "/api/gmail/status"],
    ["DELETE", "/api/gmail/disconnect"],
    ["POST", `/api/applications/${new mongoose.Types.ObjectId()}/gmail-draft`],
  ]) {
    it(`${method} ${route.replace(/[a-f0-9]{24}/, ":id")} needs a token`, async () => {
      const res = await realFetch(urlOf(server, route), { method });
      assert.equal(res.status, 401);
    });
  }

  it("an OAuth state cannot be used as a login token", async () => {
    const findById = mock.method(User, "findById", async () => ({ _id: USER._id }));
    const res = await realFetch(urlOf(server, "/api/gmail/status"), {
      headers: { Authorization: `Bearer ${createState(USER._id).state}` },
    });
    assert.equal(res.status, 401);
    // Refused for having an audience, before any user lookup
    assert.equal(findById.mock.callCount(), 0);
  });

  it("protect still accepts a normal login token and refuses other algorithms", async () => {
    // One mock serves both protect (awaits it: a truthy user) and the status query (.select)
    mock.method(User, "findById", () => ({ _id: USER._id, select: async () => ({ gmail: {} }) }));
    const login = jwt.sign({ id: String(USER._id) }, TEST_ENV.JWT_SECRET, { expiresIn: "7d" });
    let res = await realFetch(urlOf(server, "/api/gmail/status"), { headers: { Authorization: `Bearer ${login}` } });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).connected, false);

    const hs512 = jwt.sign({ id: String(USER._id) }, TEST_ENV.JWT_SECRET, { algorithm: "HS512", expiresIn: "7d" });
    res = await realFetch(urlOf(server, "/api/gmail/status"), { headers: { Authorization: `Bearer ${hs512}` } });
    assert.equal(res.status, 401);
  });

  describe("GET /api/gmail/callback", () => {
    const send = (query, nonce) =>
      realFetch(urlOf(server, `/api/gmail/callback?${new URLSearchParams(query)}`), {
        redirect: "manual",
        headers: nonce === undefined ? {} : { Cookie: `gmail_oauth_nonce=${nonce}` },
      });

    // What the real browser does: the state from /connect plus the cookie /connect set
    const callback = (query) => {
      const { state, nonce } = createState(USER._id);
      return send({ ...query, state }, nonce);
    };

    const CONNECTED = "http://app.test/profile?gmail=connected";
    const ERROR = "http://app.test/profile?gmail=error";

    it("stores the refresh token encrypted for this user and redirects to connected", async () => {
      const { calls } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      mock.method(User, "exists", async () => ({ _id: USER._id }));
      const updateOne = mock.method(User, "updateOne", async () => ({ matchedCount: 1 }));

      const res = await callback({ code: "auth-code" });

      assert.equal(res.status, 302);
      assert.equal(res.headers.get("location"), CONNECTED);
      assert.equal(calls[0].body.code, "auth-code");

      const [filter, update] = updateOne.mock.calls[0].arguments;
      assert.equal(String(filter._id), String(USER._id));
      const stored = update.$set["gmail.refreshToken"];
      assert.notEqual(stored, REFRESH_TOKEN);
      assert.ok(!stored.includes(REFRESH_TOKEN));
      assert.equal(tokenCrypto.decrypt(stored, String(USER._id)), REFRESH_TOKEN);
      // Bound to this user: it won't decrypt as anyone else's
      assert.throws(() => tokenCrypto.decrypt(stored, String(new mongoose.Types.ObjectId())));
      assert.ok(update.$set["gmail.connectedAt"] instanceof Date);

      const text = await res.text();
      assert.ok(!text.includes(REFRESH_TOKEN) && !text.includes(ACCESS_TOKEN));
    });

    it("clears the nonce cookie, so the same state can't be replayed", async () => {
      fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      mock.method(User, "exists", async () => ({ _id: USER._id }));
      mock.method(User, "updateOne", async () => ({}));

      const res = await callback({ code: "c" });
      const cookie = res.headers.get("set-cookie");
      assert.match(cookie, /^gmail_oauth_nonce=;/);
      assert.match(cookie, /Path=\/api\/gmail\/callback/);
      assert.match(cookie, /Expires=Thu, 01 Jan 1970/);
    });

    it("refuses another person's consent link (state without this browser's nonce)", async () => {
      const { fetchMock } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      const updateOne = mock.method(User, "updateOne", async () => ({}));

      const attacker = createState(new mongoose.Types.ObjectId());
      const victim = createState(USER._id);
      for (const nonce of [undefined, victim.nonce, "", "%E0%A4%A"]) {
        const res = await send({ code: "victims-code", state: attacker.state }, nonce);
        assert.equal(res.headers.get("location"), ERROR);
      }
      assert.equal(fetchMock.mock.callCount(), 0);
      assert.equal(updateOne.mock.callCount(), 0);
    });

    it("redirects to error for a bad or missing state, without calling Google", async () => {
      const { fetchMock } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      const updateOne = mock.method(User, "updateOne", async () => ({}));
      const loginToken = jwt.sign({ id: String(USER._id) }, TEST_ENV.JWT_SECRET, { expiresIn: "7d" });
      const { nonce } = createState(USER._id);

      for (const query of [{ code: "c" }, { code: "c", state: "junk" }, { code: "c", state: loginToken }]) {
        const res = await send(query, nonce);
        assert.equal(res.status, 302);
        assert.equal(res.headers.get("location"), ERROR);
      }
      assert.equal(fetchMock.mock.callCount(), 0);
      assert.equal(updateOne.mock.callCount(), 0);
    });

    it("redirects to error when the user declined or no code came back", async () => {
      const { fetchMock } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      for (const query of [{ error: "access_denied" }, {}]) {
        const res = await callback(query);
        assert.equal(res.headers.get("location"), ERROR);
      }
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("redirects to error when the exchange fails or returns no refresh token", async () => {
      mock.method(User, "exists", async () => ({ _id: USER._id }));
      const updateOne = mock.method(User, "updateOne", async () => ({}));

      fakeGoogle({ [gmail.TOKEN_URL]: () => jsonResponse(400, { error: "invalid_grant" }) });
      let res = await callback({ code: "c" });
      assert.equal(res.headers.get("location"), ERROR);

      mock.restoreAll();
      mock.method(User, "exists", async () => ({ _id: USER._id }));
      fakeGoogle({ [gmail.TOKEN_URL]: () => jsonResponse(200, { access_token: "a", scope: gmail.GMAIL_SCOPE }) });
      res = await callback({ code: "c" });
      assert.equal(res.headers.get("location"), ERROR);

      assert.equal(updateOne.mock.callCount(), 0);
    });

    it("redirects to error when the user no longer exists", async () => {
      const { fetchMock } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      mock.method(User, "exists", async () => null);
      const res = await callback({ code: "c" });
      assert.equal(res.headers.get("location"), ERROR);
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("redirects to error when the encryption key is missing, before exchanging the code", async () => {
      const { fetchMock } = fakeGoogle({ [gmail.TOKEN_URL]: tokenOk });
      delete process.env.TOKEN_ENCRYPTION_KEY;
      try {
        const res = await callback({ code: "c" });
        assert.equal(res.headers.get("location"), ERROR);
      } finally {
        process.env.TOKEN_ENCRYPTION_KEY = TEST_KEY;
      }
      assert.equal(fetchMock.mock.callCount(), 0);
    });
  });
});

// ─── Controllers with a fixed user ────────────────────────────
describe("gmail controllers (models and Google mocked)", () => {
  let server;
  const resumeName = `test-${crypto.randomBytes(8).toString("hex")}.pdf`;
  const resumePath = path.join(RESUME_DIR, resumeName);
  const profileWithResume = {
    user: USER._id,
    resume: { fileName: "Asha Rao Resume.pdf", path: path.join("uploads", "resumes", resumeName) },
  };

  const storedApplication = (overrides = {}) => ({
    _id: new mongoose.Types.ObjectId(),
    user: USER._id,
    jobPost: {
      emails: ["hr@acme.com"],
      primaryEmail: "hr@acme.com",
      companyName: "Acme Labs",
      jobRole: "Backend Developer",
      text: "Acme Labs is hiring",
    },
    subject: "Backend Developer application - Asha Rao",
    body: "Hi Acme team,\n\nI build Node.js APIs.\n\nThanks,\nAsha Rao",
    status: "draft",
    gmailDraftId: "",
    createdAt: new Date("2026-12-13T10:00:00Z"),
    updatedAt: new Date("2026-12-13T10:00:00Z"),
    ...overrides,
  });

  before(async () => {
    fs.writeFileSync(resumePath, RESUME_BYTES);

    const testApp = express();
    testApp.use((req, res, next) => {
      req.user = USER;
      next();
    });
    testApp.get("/gmail/connect", connectGmail);
    testApp.get("/gmail/status", getGmailStatus);
    testApp.delete("/gmail/disconnect", disconnectGmail);
    testApp.post("/applications/:id/gmail-draft", createGmailDraft);
    server = await listen(testApp);
  });

  after(() => {
    server.close();
    fs.rmSync(resumePath, { force: true });
  });

  afterEach(() => mock.restoreAll());

  const send = (method, route) => realFetch(urlOf(server, route), { method });

  // No response anywhere may carry a token
  const assertNoTokens = (text) => {
    assert.ok(!text.includes(REFRESH_TOKEN), "refresh token leaked");
    assert.ok(!text.includes(ACCESS_TOKEN), "access token leaked");
    assert.ok(!/refreshToken|access_token|refresh_token/.test(text), "token field leaked");
  };

  describe("GET /connect", () => {
    it("returns the consent URL and sets the matching HttpOnly nonce cookie", async () => {
      const res = await send("GET", "/gmail/connect");
      const text = await res.text();
      const body = JSON.parse(text);
      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.ok(!text.includes(TEST_ENV.GOOGLE_CLIENT_SECRET));

      const cookie = res.headers.get("set-cookie");
      const nonce = /^gmail_oauth_nonce=([0-9a-f]{64});/.exec(cookie)[1];
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Lax/);
      assert.match(cookie, /Path=\/api\/gmail\/callback/);
      assert.match(cookie, /Max-Age=600/);
      // http redirect URI in tests, so not Secure; an https one turns it on
      assert.doesNotMatch(cookie, /Secure/);
      assert.ok(!text.includes(nonce));

      const url = new URL(body.url);
      assert.equal(url.searchParams.get("scope"), gmail.GMAIL_SCOPE);
      assert.equal(readState(url.searchParams.get("state"), nonce), String(USER._id));
    });

    it("marks the cookie Secure when the redirect URI is https", async () => {
      const saved = process.env.GOOGLE_REDIRECT_URI;
      process.env.GOOGLE_REDIRECT_URI = "https://api.example.com/api/gmail/callback";
      try {
        const res = await send("GET", "/gmail/connect");
        assert.match(res.headers.get("set-cookie"), /Secure/);
      } finally {
        process.env.GOOGLE_REDIRECT_URI = saved;
      }
    });

    it("returns 500 when Google or the encryption key is not configured", async () => {
      for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_REDIRECT_URI", "TOKEN_ENCRYPTION_KEY"]) {
        const saved = process.env[name];
        delete process.env[name];
        try {
          const res = await send("GET", "/gmail/connect");
          const body = await res.json();
          assert.equal(res.status, 500, name);
          assert.equal(body.message, "Gmail is not configured on the server");
          assert.equal(body.url, undefined);
        } finally {
          process.env[name] = saved;
        }
      }
    });
  });

  describe("GET /status", () => {
    it("reports connected with the date, and never the token", async () => {
      const { selectArgs } = mockUserWithToken();
      const res = await send("GET", "/gmail/status");
      const text = await res.text();
      const body = JSON.parse(text);
      assert.equal(res.status, 200);
      assert.equal(body.connected, true);
      assert.equal(body.connectedAt, "2026-12-13T10:00:00.000Z");
      assert.deepEqual(selectArgs, ["+gmail.refreshToken"]);
      assertNoTokens(text);
    });

    it("reports not connected", async () => {
      mockUserWithToken(null);
      const body = await (await send("GET", "/gmail/status")).json();
      assert.equal(body.connected, false);
      assert.equal(body.connectedAt, null);
    });
  });

  describe("DELETE /disconnect", () => {
    it("revokes the token at Google and removes it", async () => {
      mockUserWithToken();
      const { calls } = fakeGoogle({ [gmail.REVOKE_URL]: () => jsonResponse(200, {}) });
      const updateOne = mock.method(User, "updateOne", async () => ({}));

      const res = await send("DELETE", "/gmail/disconnect");
      const text = await res.text();
      assert.equal(res.status, 200);
      assert.equal(JSON.parse(text).message, "Gmail disconnected");
      assert.deepEqual(calls[0].body, { token: REFRESH_TOKEN });
      assert.deepEqual(updateOne.mock.calls[0].arguments[1], { $unset: { gmail: "" } });
      assertNoTokens(text);
    });

    it("still removes the token when Google's revoke fails", async () => {
      mockUserWithToken();
      fakeGoogle({ [gmail.REVOKE_URL]: () => jsonResponse(503, {}) });
      const updateOne = mock.method(User, "updateOne", async () => ({}));
      const res = await send("DELETE", "/gmail/disconnect");
      assert.equal(res.status, 200);
      assert.equal(updateOne.mock.callCount(), 1);
    });

    it("succeeds without calling Google when not connected", async () => {
      mockUserWithToken(null);
      const { fetchMock } = fakeGoogle({});
      mock.method(User, "updateOne", async () => ({}));
      const res = await send("DELETE", "/gmail/disconnect");
      assert.equal(res.status, 200);
      assert.equal(fetchMock.mock.callCount(), 0);
    });
  });

  describe("POST /applications/:id/gmail-draft", () => {
    const draftUrl = (id) => `/applications/${id}/gmail-draft`;

    // Everything in place: connected, recipient, resume, Google answering
    const happyPath = (application = storedApplication()) => {
      mock.method(Application, "findOne", async () => application);
      mockUserWithToken();
      mock.method(Profile, "findOne", async () => profileWithResume);
      const google = fakeGoogle({
        [gmail.TOKEN_URL]: tokenOk,
        [gmail.DRAFTS_URL]: () => jsonResponse(200, { id: "r-123", message: { id: "m-1" } }),
      });
      const update = mock.method(Application, "findOneAndUpdate", async (filter, change) => ({
        ...application,
        ...change.$set,
      }));
      return { application, google, update };
    };

    it("creates the draft with the resume attached and marks the application saved_to_gmail", async () => {
      const { application, google, update } = happyPath();

      const res = await send("POST", draftUrl(application._id));
      const text = await res.text();
      const body = JSON.parse(text);

      assert.equal(res.status, 200);
      assert.equal(body.message, "Draft saved to Gmail");
      assert.equal(body.application.status, "saved_to_gmail");
      assert.equal(body.application.gmailDraftId, "r-123");
      assertNoTokens(text);

      // Refresh first, then the draft with the fresh access token
      assert.equal(google.calls[0].body.grant_type, "refresh_token");
      assert.equal(google.calls[0].body.refresh_token, REFRESH_TOKEN);
      assert.equal(google.calls[1].init.headers.Authorization, `Bearer ${ACCESS_TOKEN}`);

      const mime = Buffer.from(google.calls[1].body.message.raw, "base64url").toString("utf8");
      const { headers } = splitMime(mime);
      assert.equal(headerValue(headers, "To"), "hr@acme.com");
      assert.equal(decodeEncodedWords(headerValue(headers, "Subject")), application.subject);
      const [textPart, pdf] = mimeParts(mime);
      assert.equal(textPart.content.toString("utf8"), application.body.replace(/\n/g, "\r\n"));
      assert.ok(pdf.content.equals(RESUME_BYTES));
      assert.match(pdf.headers, /filename="Asha Rao Resume.pdf"/);

      const [filter, change] = update.mock.calls[0].arguments;
      assert.deepEqual(filter, { _id: application._id, user: USER._id });
      assert.deepEqual(change, { $set: { gmailDraftId: "r-123", status: "saved_to_gmail" } });
    });

    it("looks the application up only for the signed-in user", async () => {
      const findOne = mock.method(Application, "findOne", async () => null);
      const id = new mongoose.Types.ObjectId();
      await send("POST", draftUrl(id));
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { _id: String(id), user: USER._id });
    });

    it("returns 404 for a malformed, missing or someone else's id", async () => {
      const findOne = mock.method(Application, "findOne", async () => null);
      for (const id of ["not-an-id", new mongoose.Types.ObjectId()]) {
        const res = await send("POST", draftUrl(id));
        assert.equal(res.status, 404);
        assert.equal((await res.json()).message, "Application not found");
      }
      assert.equal(findOne.mock.callCount(), 1);
    });

    it("returns 400 when Gmail is not connected", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mockUserWithToken(null);
      const { fetchMock } = fakeGoogle({});
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 400);
      assert.equal((await res.json()).message, "Gmail is not connected. Please connect Gmail first");
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("treats a token that no longer decrypts as not connected", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mock.method(User, "findById", () => ({
        select: async () => ({ gmail: { refreshToken: "garbage:value:here" } }),
      }));
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 400);
    });

    it("refuses a token copied from another user's record", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      const otherUsersToken = tokenCrypto.encrypt(REFRESH_TOKEN, String(new mongoose.Types.ObjectId()));
      mock.method(User, "findById", () => ({
        select: async () => ({ gmail: { refreshToken: otherUsersToken } }),
      }));
      const { fetchMock } = fakeGoogle({});
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 400);
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("returns 400 when there is no recipient", async () => {
      mock.method(Application, "findOne", async () =>
        storedApplication({ jobPost: { emails: [], primaryEmail: "", text: "x" } })
      );
      mockUserWithToken();
      const { fetchMock } = fakeGoogle({});
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 400);
      assert.equal((await res.json()).message, "This application has no recipient email");
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("returns 400 when there is no resume, or the file is gone", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mockUserWithToken();
      const { fetchMock } = fakeGoogle({});
      const profiles = [
        null,
        { user: USER._id },
        { user: USER._id, resume: { fileName: "r.pdf", path: path.join("uploads", "resumes", "missing.pdf") } },
        { user: USER._id, resume: { fileName: "r.pdf", path: path.join("..", "package.json") } },
      ];
      for (const profile of profiles) {
        mock.method(Profile, "findOne", async () => profile);
        const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
        assert.equal(res.status, 400);
        assert.equal((await res.json()).message, "Please upload your resume before saving to Gmail");
      }
      assert.equal(fetchMock.mock.callCount(), 0);
    });

    it("returns 502 when Gmail fails, and changes nothing", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mockUserWithToken();
      mock.method(Profile, "findOne", async () => profileWithResume);
      fakeGoogle({
        [gmail.TOKEN_URL]: tokenOk,
        [gmail.DRAFTS_URL]: () => jsonResponse(500, { error: { code: 500, message: "backend error" } }),
      });
      const update = mock.method(Application, "findOneAndUpdate", async () => null);
      const userUpdate = mock.method(User, "updateOne", async () => ({}));

      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      const text = await res.text();
      assert.equal(res.status, 502);
      assert.equal(JSON.parse(text).message, "Could not save the draft to Gmail, please try again");
      assert.equal(update.mock.callCount(), 0);
      assert.equal(userUpdate.mock.callCount(), 0);
      assertNoTokens(text);
    });

    it("returns 502 when Google can't be reached", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mockUserWithToken();
      mock.method(Profile, "findOne", async () => profileWithResume);
      fakeGoogle({
        [gmail.TOKEN_URL]: () => {
          throw new TypeError("fetch failed");
        },
      });
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 502);
    });

    it("forgets a revoked token and asks to reconnect (400)", async () => {
      mock.method(Application, "findOne", async () => storedApplication());
      mockUserWithToken();
      mock.method(Profile, "findOne", async () => profileWithResume);
      fakeGoogle({ [gmail.TOKEN_URL]: () => jsonResponse(400, { error: "invalid_grant" }) });
      const userUpdate = mock.method(User, "updateOne", async () => ({}));

      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 400);
      assert.equal((await res.json()).message, "Gmail is not connected. Please connect Gmail first");
      assert.deepEqual(userUpdate.mock.calls[0].arguments, [{ _id: USER._id }, { $unset: { gmail: "" } }]);
    });

    it("returns 404 if the application was deleted while saving", async () => {
      const { application, update } = happyPath();
      update.mock.mockImplementation(async () => null);
      const res = await send("POST", draftUrl(application._id));
      assert.equal(res.status, 404);
    });

    it("returns 500 (not 502) for an unexpected error", async () => {
      mock.method(Application, "findOne", async () => {
        throw new Error("db down");
      });
      const res = await send("POST", draftUrl(new mongoose.Types.ObjectId()));
      assert.equal(res.status, 500);
      assert.equal((await res.json()).message, "Server error");
    });
  });
});

describe("gmail draft rate limit", () => {
  it("is wired on POST /:id/gmail-draft after protect", () => {
    const protectIndex = applicationRoutes.stack.findIndex((layer) => layer.name === "protect");
    const draftIndex = applicationRoutes.stack.findIndex(
      (layer) => layer.route && layer.route.path === "/:id/gmail-draft" && layer.route.methods.post
    );
    assert.ok(protectIndex >= 0 && protectIndex < draftIndex);

    const handlers = applicationRoutes.stack[draftIndex].route.stack.map((layer) => layer.handle);
    assert.equal(handlers.length, 2);
    assert.equal(typeof handlers[0].resetKey, "function");
    assert.equal(handlers[1], createGmailDraft);
  });

  it("limits per user and returns a clear 429", async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.user = { _id: req.headers["x-test-user"] };
      next();
    });
    testApp.post("/x", createGmailDraftLimiter({ perMinute: 2 }), (req, res) => res.status(200).json({ ok: true }));
    const server = await listen(testApp);

    try {
      const hit = (user) => realFetch(urlOf(server, "/x"), { method: "POST", headers: { "x-test-user": user } });
      assert.equal((await hit("a")).status, 200);
      assert.equal((await hit("a")).status, 200);
      const res = await hit("a");
      assert.equal(res.status, 429);
      assert.equal((await res.json()).message, GMAIL_DRAFT_LIMIT_MESSAGE);
      assert.equal((await hit("b")).status, 200);
    } finally {
      server.close();
    }
  });
});
