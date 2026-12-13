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

// Signed, short-lived, and names the user who started the flow
const createState = (userId) =>
  jwt.sign({ nonce: crypto.randomBytes(16).toString("hex") }, process.env.JWT_SECRET, {
    algorithm: STATE_ALGORITHM,
    audience: STATE_AUDIENCE,
    subject: String(userId),
    expiresIn: STATE_TTL,
  });

// Returns the user id from a valid state, or null
const readState = (state) => {
  if (typeof state !== "string" || !state) return null;
  try {
    const decoded = jwt.verify(state, process.env.JWT_SECRET, {
      algorithms: [STATE_ALGORITHM],
      audience: STATE_AUDIENCE,
    });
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
    return tokenCrypto.decrypt(stored);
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

    res.status(200).json({
      success: true,
      message: "Gmail consent URL created",
      url: gmail.buildConsentUrl(createState(req.user._id)),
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

    const userId = readState(state);
    if (!userId) {
      console.error("GmailCallback Error: invalid or expired state");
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
          "gmail.refreshToken": tokenCrypto.encrypt(refreshToken),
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
};
