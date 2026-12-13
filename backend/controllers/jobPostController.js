const { recognizeImage, OcrBusyError, OcrTimeoutError } = require("../services/ocr");
const { detectImageType, readImageSize, parseJobPost } = require("../utils/jobPostParser");
const { JOB_POST_IMAGE_ERROR } = require("../config/multer");

const MAX_TEXT_LENGTH = 20000;

// A 5 MB file can still declare a huge image that takes gigabytes to decode.
// 16 MP / 10,000 px per side fits phone screenshots, including long scrolling ones.
const MAX_IMAGE_PIXELS = 16 * 1000 * 1000;
const MAX_IMAGE_SIDE = 10000;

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

      // Refuse oversized or unreadable images before anything decodes them
      const size = readImageSize(req.file.buffer, detectedType);
      if (!size || !size.width || !size.height) {
        return res.status(400).json({
          success: false,
          message: "The image could not be read",
        });
      }
      if (
        size.width > MAX_IMAGE_SIDE ||
        size.height > MAX_IMAGE_SIDE ||
        size.width * size.height > MAX_IMAGE_PIXELS
      ) {
        return res.status(400).json({
          success: false,
          message: "Image dimensions too large. Maximum is 16 megapixels",
        });
      }

      try {
        text = await recognizeImage(req.file.buffer);
      } catch (error) {
        if (error instanceof OcrBusyError || error instanceof OcrTimeoutError) {
          return res.status(503).json({
            success: false,
            message: "Image reading is busy right now, please try again shortly",
          });
        }
        throw error;
      } finally {
        // The image only ever lived in memory; let it go as soon as OCR is done
        req.file.buffer = null;
      }
      source = "image";

      // OCR output has no natural limit; keep parsing bounded like pasted text
      text = text.slice(0, MAX_TEXT_LENGTH);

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
