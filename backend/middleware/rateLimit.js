const { rateLimit } = require("express-rate-limit");

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const GENERATE_PER_MINUTE = 5;
const GENERATE_PER_DAY = 30;

const MINUTE_LIMIT_MESSAGE = `You can generate at most ${GENERATE_PER_MINUTE} emails a minute. Please wait a minute and try again.`;
const DAY_LIMIT_MESSAGE = `You have reached the daily limit of ${GENERATE_PER_DAY} generated emails. Please try again tomorrow.`;

// Runs after `protect`, so every request has a user; limits are per account, not per IP
const perUserLimiter = ({ windowMs, limit, message }) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: (req) => String(req.user._id),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ success: false, message });
    },
  });

// Each call gets its own in-memory counters (tests build fresh ones; options override the limits)
const createGenerateLimiters = ({
  perMinute = GENERATE_PER_MINUTE,
  perDay = GENERATE_PER_DAY,
} = {}) => [
  // The minute check runs first, so requests it refuses don't use up the daily allowance
  perUserLimiter({ windowMs: MINUTE_MS, limit: perMinute, message: MINUTE_LIMIT_MESSAGE }),
  perUserLimiter({ windowMs: DAY_MS, limit: perDay, message: DAY_LIMIT_MESSAGE }),
];

const GMAIL_DRAFTS_PER_MINUTE = 10;
const GMAIL_DRAFT_LIMIT_MESSAGE = `You can save at most ${GMAIL_DRAFTS_PER_MINUTE} drafts to Gmail a minute. Please wait a minute and try again.`;

// Each save calls Google twice (token refresh + create draft), so it is limited per user too
const createGmailDraftLimiter = ({ perMinute = GMAIL_DRAFTS_PER_MINUTE } = {}) =>
  perUserLimiter({ windowMs: MINUTE_MS, limit: perMinute, message: GMAIL_DRAFT_LIMIT_MESSAGE });

module.exports = {
  createGenerateLimiters,
  createGmailDraftLimiter,
  GMAIL_DRAFTS_PER_MINUTE,
  GMAIL_DRAFT_LIMIT_MESSAGE,
  GENERATE_PER_MINUTE,
  GENERATE_PER_DAY,
  MINUTE_LIMIT_MESSAGE,
  DAY_LIMIT_MESSAGE,
};
