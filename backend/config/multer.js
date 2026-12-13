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

module.exports = { uploadResume, BACKEND_ROOT, RESUME_DIR };
