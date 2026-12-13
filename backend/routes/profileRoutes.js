const express = require("express");
const {
  getProfile,
  updateProfile,
  uploadResume,
  downloadResume,
} = require("../controllers/profileController");
const { protect } = require("../middleware/auth");
const { uploadResume: handleResumeUpload } = require("../config/multer");

const router = express.Router();

// Every profile route needs a logged-in user
router.use(protect);

router.get("/", getProfile);
router.put("/", updateProfile);
router.post("/resume", handleResumeUpload, uploadResume);
router.get("/resume", downloadResume);

module.exports = router;
