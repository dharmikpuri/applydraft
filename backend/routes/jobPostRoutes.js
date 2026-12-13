const express = require("express");
const { extractJobPost } = require("../controllers/jobPostController");
const { protect } = require("../middleware/auth");
const { uploadJobPostImage } = require("../config/multer");

const router = express.Router();

// Every job post route needs a logged-in user
router.use(protect);

// Screenshot (multipart "image") or pasted text (JSON { text })
router.post("/extract", uploadJobPostImage, extractJobPost);

module.exports = router;
