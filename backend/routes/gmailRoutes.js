const express = require("express");
const {
  connectGmail,
  gmailCallback,
  getGmailStatus,
  disconnectGmail,
} = require("../controllers/gmailController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Google redirects the browser here without our login token; the signed state identifies the user
router.get("/callback", gmailCallback);

router.get("/connect", protect, connectGmail);
router.get("/status", protect, getGmailStatus);
router.delete("/disconnect", protect, disconnectGmail);

module.exports = router;
