const express = require("express");
const {
  generateApplication,
  getApplications,
  getApplication,
  updateApplication,
  deleteApplication,
} = require("../controllers/applicationController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Every application route needs a logged-in user
router.use(protect);

router.post("/generate", generateApplication);
router.get("/", getApplications);
router.get("/:id", getApplication);
router.put("/:id", updateApplication);
router.delete("/:id", deleteApplication);

module.exports = router;
