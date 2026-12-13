const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Application = require("../models/Application");
const Profile = require("../models/Profile");
const gemini = require("../services/gemini");
const gmail = require("../services/gmail");
const { getStoredRefreshToken, clearStoredToken } = require("./gmailController");
const { BACKEND_ROOT, RESUME_DIR } = require("../config/multer");

const MAX_TEXT_LENGTH = 20000;
const MAX_SHORT_FIELD_LENGTH = 200;
const MAX_EMAILS = 20;
const MAX_RAW_EMAILS = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 5000;
const EDITABLE_FIELDS = ["subject", "body"];

const SHORT_FIELD_LABELS = {
  companyName: "Company name",
  jobRole: "Job role",
};

// Length is capped before the regex runs, so it stays cheap
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isValidEmail = (value) =>
  typeof value === "string" &&
  value.length <= MAX_EMAIL_LENGTH &&
  EMAIL_PATTERN.test(value);

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const toPublicApplication = (application) => ({
  id: application._id,
  user: application.user,
  jobPost: {
    emails: application.jobPost?.emails || [],
    primaryEmail: application.jobPost?.primaryEmail || "",
    companyName: application.jobPost?.companyName || "",
    jobRole: application.jobPost?.jobRole || "",
    text: application.jobPost?.text || "",
  },
  subject: application.subject,
  body: application.body,
  status: application.status,
  gmailDraftId: application.gmailDraftId || "",
  createdAt: application.createdAt,
  updatedAt: application.updatedAt,
});

const notFound = (res) =>
  res.status(404).json({
    success: false,
    message: "Application not found",
  });

// Returns { error } or { jobPost } from the request body
const buildJobPost = (body) => {
  const input = body.jobPost;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Job post is required" };
  }

  if (typeof input.text !== "string" || !input.text.trim()) {
    return { error: "Job post text is required" };
  }
  const text = input.text.trim();
  if (text.length > MAX_TEXT_LENGTH) {
    return { error: `Job post text cannot exceed ${MAX_TEXT_LENGTH} characters` };
  }

  const jobPost = { text, emails: [], primaryEmail: "", companyName: "", jobRole: "" };

  for (const field of Object.keys(SHORT_FIELD_LABELS)) {
    if (input[field] === undefined || input[field] === null) continue;

    if (typeof input[field] !== "string") {
      return { error: `${SHORT_FIELD_LABELS[field]} must be a string` };
    }
    const value = input[field].trim();
    if (value.length > MAX_SHORT_FIELD_LENGTH) {
      return {
        error: `${SHORT_FIELD_LABELS[field]} cannot exceed ${MAX_SHORT_FIELD_LENGTH} characters`,
      };
    }
    jobPost[field] = value;
  }

  if (input.emails !== undefined && input.emails !== null) {
    if (
      !Array.isArray(input.emails) ||
      !input.emails.every((email) => typeof email === "string")
    ) {
      return { error: "Emails must be an array of strings" };
    }

    // Refuse huge lists before checking each one; blanks and duplicates get some slack
    if (input.emails.length > MAX_RAW_EMAILS) {
      return { error: `You can add at most ${MAX_EMAILS} emails` };
    }

    const seen = new Set();
    for (const raw of input.emails) {
      const email = raw.trim();
      if (!email) continue;
      if (!isValidEmail(email)) {
        return { error: `"${email.slice(0, 50)}" is not a valid email address` };
      }
      const key = email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      jobPost.emails.push(email);
    }

    if (jobPost.emails.length > MAX_EMAILS) {
      return { error: `You can add at most ${MAX_EMAILS} emails` };
    }
  }

  if (input.primaryEmail !== undefined && input.primaryEmail !== null) {
    if (typeof input.primaryEmail !== "string") {
      return { error: "Primary email must be a string" };
    }
    const primaryEmail = input.primaryEmail.trim();
    if (primaryEmail && !isValidEmail(primaryEmail)) {
      return { error: "Primary email must be a valid email address" };
    }
    jobPost.primaryEmail = primaryEmail;
  }

  return { jobPost };
};

// Returns { error } or { updates } for PUT /:id — only subject and body may change
const buildApplicationUpdates = (body) => {
  const unknown = Object.keys(body).filter((key) => !EDITABLE_FIELDS.includes(key));
  if (unknown.length) {
    return { error: "Only subject and body can be edited" };
  }

  const updates = {};

  if (body.subject !== undefined) {
    if (!isNonEmptyString(body.subject)) {
      return { error: "Subject must be a non-empty string" };
    }
    const subject = body.subject.trim();
    if (subject.length > MAX_SUBJECT_LENGTH) {
      return { error: `Subject cannot exceed ${MAX_SUBJECT_LENGTH} characters` };
    }
    updates.subject = subject;
  }

  if (body.body !== undefined) {
    if (!isNonEmptyString(body.body)) {
      return { error: "Body must be a non-empty string" };
    }
    const emailBody = body.body.trim();
    if (emailBody.length > MAX_BODY_LENGTH) {
      return { error: `Body cannot exceed ${MAX_BODY_LENGTH} characters` };
    }
    updates.body = emailBody;
  }

  if (!Object.keys(updates).length) {
    return { error: "Please provide a subject or body to update" };
  }

  return { updates };
};

// Reads the user's resume PDF, only ever from the resumes folder; null if missing
const readResume = async (relativePath) => {
  const absPath = path.join(BACKEND_ROOT, relativePath);
  if (path.dirname(absPath) !== RESUME_DIR) return null;

  try {
    return await fs.promises.readFile(absPath);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

// ─── POST /api/applications/generate ──────────────────────────
const generateApplication = async (req, res) => {
  try {
    const { error, jobPost } = buildJobPost(req.body || {});

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    const profile = await Profile.findOne({ user: req.user._id });
    const resumePdf =
      profile && profile.resume && profile.resume.path
        ? await readResume(profile.resume.path)
        : null;

    if (!resumePdf) {
      return res.status(400).json({
        success: false,
        message: "Please upload your resume before generating an email",
      });
    }

    let draft;
    try {
      draft = await gemini.generateEmailDraft({
        jobPost,
        profile,
        candidateName: req.user.name,
        resumePdf,
      });
    } catch (error) {
      if (error instanceof gemini.GeminiError) {
        console.error("GenerateApplication Gemini Error:", error.message);
        return res.status(502).json({
          success: false,
          message: "Could not generate the email right now, please try again",
        });
      }
      throw error;
    }

    const application = await Application.create({
      user: req.user._id,
      jobPost,
      subject: draft.subject,
      body: draft.body,
      status: "draft",
    });

    res.status(201).json({
      success: true,
      message: "Email draft generated successfully",
      application: toPublicApplication(application),
    });
  } catch (error) {
    console.error("GenerateApplication Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── GET /api/applications ────────────────────────────────────
const getApplications = async (req, res) => {
  try {
    const applications = await Application.find({ user: req.user._id }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      message: "Applications fetched successfully",
      applications: applications.map(toPublicApplication),
    });
  } catch (error) {
    console.error("GetApplications Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── GET /api/applications/:id ────────────────────────────────
const getApplication = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    // Scoped to the user, so someone else's id looks exactly like a missing one
    const application = await Application.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!application) return notFound(res);

    res.status(200).json({
      success: true,
      message: "Application fetched successfully",
      application: toPublicApplication(application),
    });
  } catch (error) {
    console.error("GetApplication Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── PUT /api/applications/:id ────────────────────────────────
const updateApplication = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const { error, updates } = buildApplicationUpdates(req.body || {});

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    const application = await Application.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!application) return notFound(res);

    res.status(200).json({
      success: true,
      message: "Application updated successfully",
      application: toPublicApplication(application),
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)[0].message,
      });
    }

    console.error("UpdateApplication Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── DELETE /api/applications/:id ─────────────────────────────
const deleteApplication = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const application = await Application.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!application) return notFound(res);

    res.status(200).json({
      success: true,
      message: "Application deleted successfully",
    });
  } catch (error) {
    console.error("DeleteApplication Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

const gmailNotConnected = (res) =>
  res.status(400).json({
    success: false,
    message: "Gmail is not connected. Please connect Gmail first",
  });

const gmailFailed = (res) =>
  res.status(502).json({
    success: false,
    message: "Could not save the draft to Gmail, please try again",
  });

// ─── POST /api/applications/:id/gmail-draft ───────────────────
const createGmailDraft = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

    const application = await Application.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!application) return notFound(res);

    const refreshToken = await getStoredRefreshToken(req.user._id);
    if (!refreshToken) return gmailNotConnected(res);

    const to = application.jobPost?.primaryEmail || "";
    if (!isValidEmail(to)) {
      return res.status(400).json({
        success: false,
        message: "This application has no recipient email",
      });
    }

    const profile = await Profile.findOne({ user: req.user._id });
    const resumePdf =
      profile && profile.resume && profile.resume.path
        ? await readResume(profile.resume.path)
        : null;

    if (!resumePdf) {
      return res.status(400).json({
        success: false,
        message: "Please upload your resume before saving to Gmail",
      });
    }

    let draftId;
    try {
      const accessToken = await gmail.getAccessToken(refreshToken);
      const mime = gmail.buildMimeMessage({
        to,
        subject: application.subject,
        body: application.body,
        attachment: { fileName: profile.resume.fileName, content: resumePdf },
      });
      draftId = await gmail.createDraft(accessToken, mime);
    } catch (error) {
      if (error instanceof gmail.GmailError) {
        console.error("CreateGmailDraft Gmail Error:", error.message);

        // Revoked or expired at Google: forget it so the app offers "connect" again
        if (error.invalidGrant) {
          await clearStoredToken(req.user._id);
          return gmailNotConnected(res);
        }
        return gmailFailed(res);
      }
      throw error;
    }

    const updated = await Application.findOneAndUpdate(
      { _id: application._id, user: req.user._id },
      { $set: { gmailDraftId: draftId, status: "saved_to_gmail" } },
      { returnDocument: "after", runValidators: true }
    );
    // Deleted while the draft was being created; the Gmail draft still exists
    if (!updated) return notFound(res);

    res.status(200).json({
      success: true,
      message: "Draft saved to Gmail",
      application: toPublicApplication(updated),
    });
  } catch (error) {
    console.error("CreateGmailDraft Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

module.exports = {
  generateApplication,
  getApplications,
  getApplication,
  updateApplication,
  deleteApplication,
  createGmailDraft,
};
