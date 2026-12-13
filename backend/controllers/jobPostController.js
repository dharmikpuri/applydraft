const { recognizeImage } = require("../services/ocr");
const { detectImageType, parseJobPost } = require("../utils/jobPostParser");
const { JOB_POST_IMAGE_ERROR } = require("../config/multer");

const MAX_TEXT_LENGTH = 20000;

// ─── POST /api/job-posts/extract ──────────────────────────────
// Either a screenshot (multipart field "image") or pasted text (JSON { text })
const extractJobPost = async (req, res) => {
  try {
    let text;
    let source;

    if (req.file) {
      // The mimetype comes from the client, so check the file's own signature too
      const detectedType = detectImageType(req.file.buffer);
      if (!detectedType || detectedType !== req.file.mimetype) {
        return res.status(400).json({
          success: false,
          message: JOB_POST_IMAGE_ERROR,
        });
      }

      try {
        text = await recognizeImage(req.file.buffer);
      } finally {
        // The image only ever lived in memory; let it go as soon as OCR is done
        req.file.buffer = null;
      }
      source = "image";

      if (!text) {
        return res.status(422).json({
          success: false,
          message: "Could not read any text from the image",
        });
      }
    } else {
      const body = req.body || {};

      if (body.text !== undefined && typeof body.text !== "string") {
        return res.status(400).json({
          success: false,
          message: "Text must be a string",
        });
      }

      text = (body.text || "").trim();
      source = "text";

      if (!text) {
        return res.status(400).json({
          success: false,
          message: "Please upload a job post image or paste its text",
        });
      }

      if (text.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({
          success: false,
          message: `Text cannot exceed ${MAX_TEXT_LENGTH} characters`,
        });
      }
    }

    res.status(200).json({
      success: true,
      message: "Job post extracted successfully",
      jobPost: { source, ...parseJobPost(text), text },
    });
  } catch (error) {
    console.error("ExtractJobPost Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

module.exports = { extractJobPost };
