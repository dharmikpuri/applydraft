const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

// Backend root; resume paths are stored relative to it
const BACKEND_ROOT = path.join(__dirname, "..");
const RESUME_DIR = path.join(BACKEND_ROOT, "uploads", "resumes");
const MAX_RESUME_SIZE = 2 * 1024 * 1024; // 2 MB

fs.mkdirSync(RESUME_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, RESUME_DIR);
  },
  // The client's file name never touches the disk — only our own unique name
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    cb(null, `${req.user._id}-${unique}.pdf`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype !== "application/pdf") {
    const error = new Error("Only PDF files are allowed");
    error.status = 400;
    return cb(error);
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  // Only the single file part is accepted — no text fields, so nothing large is buffered in memory
  limits: { fileSize: MAX_RESUME_SIZE, files: 1, fields: 0, parts: 1 },
});

// Runs the upload and turns multer / file-type errors into 400 JSON responses
const uploadResume = (req, res, next) => {
  upload.single("resume")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "File too large. Maximum size is 2 MB"
          : `Upload error: ${err.message}`;

      return res.status(400).json({ success: false, message });
    }

    if (err.status === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }

    next(err);
  });
};

// ─── Job post screenshots ─────────────────────────────────────
// Kept in memory only: the image is OCR'd from the buffer and never written to disk
const MAX_JOB_POST_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const JOB_POST_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const JOB_POST_IMAGE_ERROR = "Only PNG, JPG or WEBP images are allowed";

const jobPostImageUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (!JOB_POST_IMAGE_TYPES.includes(file.mimetype)) {
      const error = new Error(JOB_POST_IMAGE_ERROR);
      error.status = 400;
      return cb(error);
    }
    cb(null, true);
  },
  // Only the single file part is accepted, as with the resume upload
  limits: { fileSize: MAX_JOB_POST_IMAGE_SIZE, files: 1, fields: 0, parts: 1 },
});

// Multer skips non-multipart requests, so pasted-text JSON passes straight through
const uploadJobPostImage = (req, res, next) => {
  jobPostImageUpload.single("image")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "File too large. Maximum size is 5 MB"
          : `Upload error: ${err.message}`;

      return res.status(400).json({ success: false, message });
    }

    if (err.status === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }

    next(err);
  });
};

module.exports = {
  uploadResume,
  uploadJobPostImage,
  JOB_POST_IMAGE_ERROR,
  BACKEND_ROOT,
  RESUME_DIR,
};
