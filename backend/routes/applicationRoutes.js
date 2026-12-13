const express = require("express");
const {
  generateApplication,
  getApplications,
  getApplication,
  updateApplication,
  deleteApplication,
} = require("../controllers/applicationController");
const { protect } = require("../middleware/auth");
const { createGenerateLimiters } = require("../middleware/rateLimit");

const router = express.Router();

// Each generate call is a paid Gemini request, so it is limited per user
const generateLimiters = createGenerateLimiters();

// Every application route needs a logged-in user
router.use(protect);

router.post("/generate", ...generateLimiters, generateApplication);
router.get("/", getApplications);
router.get("/:id", getApplication);
router.put("/:id", updateApplication);
router.delete("/:id", deleteApplication);

module.exports = router;
