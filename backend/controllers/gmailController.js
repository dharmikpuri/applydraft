const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const gmail = require("../services/gmail");
const tokenCrypto = require("../utils/tokenCrypto");

// The OAuth state is a JWT only for this flow; login tokens have no audience,
// so neither kind can be used in place of the other
const STATE_AUDIENCE = "gmail-oauth";
const STATE_TTL = "10m";
const STATE_ALGORITHM = "HS256";

const clientUrl = () =>
  (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");

const profileRedirect = (outcome) => `${clientUrl()}/profile?gmail=${outcome}`;

// Binds the flow to the browser that started it. Without it, someone could send their own
// consent link to a victim and get the victim's Gmail linked to the sender's account.
const NONCE_COOKIE = "gmail_oauth_nonce";
const NONCE_COOKIE_PATH = "/api/gmail/callback";
const NONCE_TTL_MS = 10 * 60 * 1000;

const nonceCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: String(process.env.GOOGLE_REDIRECT_URI || "").startsWith("https://"),
  path: NONCE_COOKIE_PATH,
});

const hashNonce = (nonce) => crypto.createHash("sha256").update(nonce).digest("hex");

// Reads one cookie without adding cookie-parser
const readCookie = (req, name) => {
  for (const pair of String(req.headers.cookie || "").split(";")) {
    const index = pair.indexOf("=");
    if (index === -1) continue;
    if (pair.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(pair.slice(index + 1).trim());
      } catch (error) {
        return null;
      }
    }
  }
  return null;
};

// Signed, short-lived, names the user who started the flow, and carries a hash of the
// nonce that goes to that browser as an HttpOnly cookie
const createState = (userId) => {
  const nonce = crypto.randomBytes(32).toString("hex");
  const state = jwt.sign({ nh: hashNonce(nonce) }, process.env.JWT_SECRET, {
    algorithm: STATE_ALGORITHM,
    audience: STATE_AUDIENCE,
    subject: String(userId),
    expiresIn: STATE_TTL,
  });
  return { state, nonce };
};

// Returns the user id when the state is valid and matches this browser's nonce, else null
const readState = (state, nonce) => {
  if (typeof state !== "string" || !state) return null;
  if (typeof nonce !== "string" || !nonce) return null;
  try {
    const decoded = jwt.verify(state, process.env.JWT_SECRET, {
      algorithms: [STATE_ALGORITHM],
      audience: STATE_AUDIENCE,
    });
    if (typeof decoded.nh !== "string") return null;

    const expected = Buffer.from(decoded.nh, "hex");
    const actual = Buffer.from(hashNonce(nonce), "hex");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }
    return mongoose.isValidObjectId(decoded.sub) ? decoded.sub : null;
  } catch (error) {
    return null;
  }
};

// The user's decrypted refresh token, or null when not connected.
// A token that no longer decrypts (key changed or tampered) counts as not connected.
const getStoredRefreshToken = async (userId) => {
  const user = await User.findById(userId).select("+gmail.refreshToken");
  const stored = user && user.gmail && user.gmail.refreshToken;
  if (!stored) return null;

  try {
    return tokenCrypto.decrypt(stored, String(userId));
  } catch (error) {
    if (error instanceof tokenCrypto.TokenCryptoError) {
      console.error("Gmail Token Error:", error.message);
      return null;
    }
    throw error;
  }
};

const clearStoredToken = (userId) => User.updateOne({ _id: userId }, { $unset: { gmail: "" } });

const notConfigured = (res) =>
  res.status(500).json({
    success: false,
    message: "Gmail is not configured on the server",
  });

// ─── GET /api/gmail/connect ───────────────────────────────────
const connectGmail = async (req, res) => {
  try {
    if (!gmail.isConfigured() || !tokenCrypto.isKeyConfigured()) {
      console.error("ConnectGmail Error: Google OAuth or TOKEN_ENCRYPTION_KEY not configured");
      return notConfigured(res);
    }

    const { state, nonce } = createState(req.user._id);

    // The browser must keep this cookie for the callback, so the frontend calls
    // /connect with credentials: "include"
    res.cookie(NONCE_COOKIE, nonce, { ...nonceCookieOptions(), maxAge: NONCE_TTL_MS });
    res.status(200).json({
      success: true,
      message: "Gmail consent URL created",
      url: gmail.buildConsentUrl(state),
    });
  } catch (error) {
    console.error("ConnectGmail Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── GET /api/gmail/callback ──────────────────────────────────
// Google sends the browser here, so every outcome is a redirect back to the app
const gmailCallback = async (req, res) => {
  try {
    const { code, state, error } = req.query;

    // One use only: the nonce cookie is cleared whatever happens next
    const nonce = readCookie(req, NONCE_COOKIE);
    res.clearCookie(NONCE_COOKIE, nonceCookieOptions());

    const userId = readState(state, nonce);
    if (!userId) {
      console.error("GmailCallback Error: invalid or expired state, or not the browser that started it");
      return res.redirect(profileRedirect("error"));
    }

    // The user said no on Google's page, or Google refused
    if (error || typeof code !== "string" || !code) {
      console.error("GmailCallback Error: no authorization code");
      return res.redirect(profileRedirect("error"));
    }

    if (!gmail.isConfigured() || !tokenCrypto.isKeyConfigured()) {
      console.error("GmailCallback Error: Google OAuth or TOKEN_ENCRYPTION_KEY not configured");
      return res.redirect(profileRedirect("error"));
    }

    if (!(await User.exists({ _id: userId }))) {
      console.error("GmailCallback Error: user not found");
      return res.redirect(profileRedirect("error"));
    }

    const refreshToken = await gmail.exchangeCode(code);

    await User.updateOne(
      { _id: userId },
      {
        $set: {
          "gmail.refreshToken": tokenCrypto.encrypt(refreshToken, String(userId)),
          "gmail.connectedAt": new Date(),
        },
      }
    );

    res.redirect(profileRedirect("connected"));
  } catch (error) {
    console.error("GmailCallback Error:", error.message);
    res.redirect(profileRedirect("error"));
  }
};

// ─── GET /api/gmail/status ────────────────────────────────────
const getGmailStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("+gmail.refreshToken");
    const connected = Boolean(user && user.gmail && user.gmail.refreshToken);

    res.status(200).json({
      success: true,
      message: "Gmail status fetched successfully",
      connected,
      connectedAt: connected ? user.gmail.connectedAt || null : null,
    });
  } catch (error) {
    console.error("GetGmailStatus Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── DELETE /api/gmail/disconnect ─────────────────────────────
const disconnectGmail = async (req, res) => {
  try {
    const refreshToken = await getStoredRefreshToken(req.user._id);

    if (refreshToken) {
      // Revoke at Google, but forget it here even if Google can't be reached
      try {
        await gmail.revokeToken(refreshToken);
      } catch (error) {
        console.error("DisconnectGmail Revoke Error:", error.message);
      }
    }

    await clearStoredToken(req.user._id);

    res.status(200).json({
      success: true,
      message: "Gmail disconnected",
    });
  } catch (error) {
    console.error("DisconnectGmail Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

module.exports = {
  connectGmail,
  gmailCallback,
  getGmailStatus,
  disconnectGmail,
  getStoredRefreshToken,
  clearStoredToken,
  createState,
  readState,
  STATE_AUDIENCE,
  NONCE_COOKIE,
};
