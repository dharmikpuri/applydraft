const crypto = require("crypto");

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const DRAFTS_URL = "https://gmail.googleapis.com/gmail/v1/users/me/drafts";

// The only permission asked for: create drafts (and send them), nothing else in the mailbox
const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.compose";

const REQUEST_TIMEOUT_MS = 30 * 1000;
const BASE64_LINE_LENGTH = 76;
// Bytes of UTF-8 per encoded-word, so each "=?UTF-8?B?...?=" stays under 75 characters
const ENCODED_WORD_BYTES = 45;

// Any failure talking to Google; invalidGrant means the refresh token no longer works
class GmailError extends Error {
  constructor(message, { status, invalidGrant = false, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "GmailError";
    this.status = status;
    this.invalidGrant = invalidGrant;
  }
}

const isConfigured = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REDIRECT_URI
  );

// Google's consent page; offline + consent so a refresh token always comes back
const buildConsentUrl = (state) => {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
};

// fetch with a timeout; network failures and non-2xx answers become GmailError
const callGoogle = async (url, options, label) => {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GmailError(`${label}: request failed`, { cause: error });
  }

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    // Only Google's short error code goes into the message, never the request body
    const code = data && typeof data.error === "string" ? data.error : "";
    throw new GmailError(`${label}: HTTP ${response.status}${code ? ` ${code}` : ""}`, {
      status: response.status,
      invalidGrant: code === "invalid_grant",
    });
  }

  return data || {};
};

const postForm = (url, fields, label) =>
  callGoogle(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    },
    label
  );

// Swaps the callback's code for tokens; returns the refresh token
const exchangeCode = async (code) => {
  const data = await postForm(
    TOKEN_URL,
    {
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    },
    "Code exchange"
  );

  if (typeof data.refresh_token !== "string" || !data.refresh_token) {
    throw new GmailError("Code exchange: no refresh token returned");
  }

  // With granular consent the user can untick the permission; then there is nothing to use
  const scopes = typeof data.scope === "string" ? data.scope.split(" ") : [];
  if (!scopes.includes(GMAIL_SCOPE)) {
    throw new GmailError("Code exchange: gmail.compose permission was not granted");
  }

  return data.refresh_token;
};

// Short-lived access token from the stored refresh token
const getAccessToken = async (refreshToken) => {
  const data = await postForm(
    TOKEN_URL,
    {
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
    },
    "Token refresh"
  );

  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new GmailError("Token refresh: no access token returned");
  }
  return data.access_token;
};

// Revoking the refresh token also ends every access token issued from it
const revokeToken = async (token) => {
  await postForm(REVOKE_URL, { token }, "Token revoke");
};

// ─── MIME ─────────────────────────────────────────────────────

// Header values must never contain line breaks (header injection)
const stripLineBreaks = (value) => String(value).replace(/[\r\n]+/g, " ").trim();

// RFC 2047 encoded-words, split on character boundaries and folded onto new lines
const encodeHeaderWords = (value) => {
  const words = [];
  let chunk = "";
  for (const char of stripLineBreaks(value)) {
    if (Buffer.byteLength(chunk + char, "utf8") > ENCODED_WORD_BYTES) {
      words.push(chunk);
      chunk = "";
    }
    chunk += char;
  }
  if (chunk) words.push(chunk);
  if (!words.length) return "";

  return words
    .map((word) => `=?UTF-8?B?${Buffer.from(word, "utf8").toString("base64")}?=`)
    .join("\r\n ");
};

const base64Lines = (buffer) => {
  const encoded = buffer.toString("base64");
  const lines = [];
  for (let i = 0; i < encoded.length; i += BASE64_LINE_LENGTH) {
    lines.push(encoded.slice(i, i + BASE64_LINE_LENGTH));
  }
  return lines.join("\r\n");
};

// Keeps a safe ASCII file name that ends in .pdf
const safePdfFileName = (fileName) => {
  const base = String(fileName || "")
    .replace(/\.pdf$/i, "")
    .replace(/[^A-Za-z0-9 ._-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return `${base || "resume"}.pdf`;
};

// Builds a multipart/mixed message: plain-text body plus one PDF attachment
const buildMimeMessage = ({ to, subject, body, attachment }) => {
  const boundary = `applydraft_${crypto.randomBytes(16).toString("hex")}`;
  const fileName = safePdfFileName(attachment.fileName);

  const lines = [
    `To: ${stripLineBreaks(to)}`,
    `Subject: ${encodeHeaderWords(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(String(body).replace(/\r?\n/g, "\r\n"), "utf8")),
    "",
    `--${boundary}`,
    `Content-Type: application/pdf; name="${fileName}"`,
    `Content-Disposition: attachment; filename="${fileName}"`,
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(attachment.content),
    "",
    `--${boundary}--`,
    "",
  ];

  return lines.join("\r\n");
};

// Gmail wants the whole message as base64url in message.raw
const toBase64Url = (mime) => Buffer.from(mime, "utf8").toString("base64url");

// Creates the draft and returns its id
const createDraft = async (accessToken, mime) => {
  const data = await callGoogle(
    DRAFTS_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: { raw: toBase64Url(mime) } }),
    },
    "Create draft"
  );

  if (typeof data.id !== "string" || !data.id) {
    throw new GmailError("Create draft: no draft id returned");
  }
  return data.id;
};

module.exports = {
  GmailError,
  GMAIL_SCOPE,
  AUTH_URL,
  TOKEN_URL,
  REVOKE_URL,
  DRAFTS_URL,
  isConfigured,
  buildConsentUrl,
  exchangeCode,
  getAccessToken,
  revokeToken,
  buildMimeMessage,
  toBase64Url,
  createDraft,
};
