const fs = require("fs");
const path = require("path");
const Profile = require("../models/Profile");
const { BACKEND_ROOT, RESUME_DIR } = require("../config/multer");

const MAX_SKILLS = 20;
const MAX_BIO_LENGTH = 1000;
const URL_FIELDS = ["portfolioUrl", "linkedinUrl", "githubUrl"];
const URL_FIELD_LABELS = {
  portfolioUrl: "Portfolio URL",
  linkedinUrl: "LinkedIn URL",
  githubUrl: "GitHub URL",
};

// Only these fields ever leave the server — never the resume's path on disk
const toPublicProfile = (profile) => ({
  id: profile._id,
  user: profile.user,
  headline: profile.headline,
  skills: profile.skills,
  portfolioUrl: profile.portfolioUrl,
  linkedinUrl: profile.linkedinUrl,
  githubUrl: profile.githubUrl,
  bio: profile.bio,
  projects: profile.projects,
  resume:
    profile.resume && profile.resume.fileName
      ? {
          fileName: profile.resume.fileName,
          uploadedAt: profile.resume.uploadedAt,
        }
      : null,
  createdAt: profile.createdAt,
  updatedAt: profile.updatedAt,
});

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

// Empty string clears the field; anything else must be an http(s) URL
const isValidUrl = (value) => {
  if (value === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (error) {
    return false;
  }
};

const resolveResumePath = (relativePath) => path.join(BACKEND_ROOT, relativePath);

// Deletes a file, ignoring "already gone"
const removeFile = async (absPath) => {
  try {
    await fs.promises.unlink(absPath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Remove File Error:", error.message);
    }
  }
};

// Reads only the first bytes and checks for the PDF signature "%PDF"
const hasPdfSignature = async (absPath) => {
  const handle = await fs.promises.open(absPath, "r");
  try {
    const buffer = Buffer.alloc(4);
    const { bytesRead } = await handle.read(buffer, 0, 4, 0);
    return bytesRead === 4 && buffer.toString("latin1") === "%PDF";
  } finally {
    await handle.close();
  }
};

// Returns { error } or { updates } from the request body
const buildProfileUpdates = (body) => {
  const updates = {};

  if (body.headline !== undefined) {
    if (typeof body.headline !== "string") {
      return { error: "Headline must be a string" };
    }
    updates.headline = body.headline.trim();
  }

  for (const field of URL_FIELDS) {
    if (body[field] === undefined) continue;

    if (typeof body[field] !== "string") {
      return { error: `${URL_FIELD_LABELS[field]} must be a string` };
    }

    const value = body[field].trim();
    if (!isValidUrl(value)) {
      return {
        error: `${URL_FIELD_LABELS[field]} must be a valid http(s) URL`,
      };
    }
    updates[field] = value;
  }

  if (body.bio !== undefined) {
    if (typeof body.bio !== "string") {
      return { error: "Bio must be a string" };
    }
    const bio = body.bio.trim();
    if (bio.length > MAX_BIO_LENGTH) {
      return { error: `Bio cannot exceed ${MAX_BIO_LENGTH} characters` };
    }
    updates.bio = bio;
  }

  if (body.skills !== undefined) {
    if (
      !Array.isArray(body.skills) ||
      !body.skills.every((skill) => typeof skill === "string")
    ) {
      return { error: "Skills must be an array of strings" };
    }

    const seen = new Set();
    const skills = [];
    for (const raw of body.skills) {
      const skill = raw.trim();
      const key = skill.toLowerCase();
      if (!skill || seen.has(key)) continue;
      seen.add(key);
      skills.push(skill);
    }

    if (skills.length > MAX_SKILLS) {
      return { error: `You can add at most ${MAX_SKILLS} skills` };
    }
    updates.skills = skills;
  }

  if (body.projects !== undefined) {
    if (!Array.isArray(body.projects)) {
      return { error: "Projects must be an array" };
    }

    const projects = [];
    for (const [index, project] of body.projects.entries()) {
      const position = index + 1;

      if (!project || typeof project !== "object" || Array.isArray(project)) {
        return { error: `Project ${position} is invalid` };
      }

      const { name, description = "", link = "" } = project;

      if (!isNonEmptyString(name)) {
        return { error: `Project ${position} needs a name` };
      }
      if (typeof description !== "string" || typeof link !== "string") {
        return {
          error: `Project ${position} description and link must be strings`,
        };
      }
      if (!isValidUrl(link.trim())) {
        return { error: `Project ${position} link must be a valid http(s) URL` };
      }

      projects.push({
        name: name.trim(),
        description: description.trim(),
        link: link.trim(),
      });
    }
    updates.projects = projects;
  }

  return { updates };
};

// ─── GET /api/profile ─────────────────────────────────────────
const getProfile = async (req, res) => {
  try {
    // Upsert so the first call creates an empty profile without racing the unique index
    const profile = await Profile.findOneAndUpdate(
      { user: req.user._id },
      { $setOnInsert: { user: req.user._id } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      message: "Profile fetched successfully",
      profile: toPublicProfile(profile),
    });
  } catch (error) {
    console.error("GetProfile Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── PUT /api/profile ─────────────────────────────────────────
const updateProfile = async (req, res) => {
  try {
    const { error, updates } = buildProfileUpdates(req.body || {});

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    const profile = await Profile.findOneAndUpdate(
      { user: req.user._id },
      { $set: updates, $setOnInsert: { user: req.user._id } },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      profile: toPublicProfile(profile),
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)[0].message,
      });
    }

    console.error("UpdateProfile Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── POST /api/profile/resume ─────────────────────────────────
const uploadResume = async (req, res) => {
  const newFilePath = req.file ? req.file.path : null;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF file",
      });
    }

    // The mimetype comes from the client, so check the file's own signature too
    if (!(await hasPdfSignature(newFilePath))) {
      await removeFile(newFilePath);
      return res.status(400).json({
        success: false,
        message: "Only PDF files are allowed",
      });
    }

    const resume = {
      fileName: req.file.originalname,
      path: path.relative(BACKEND_ROOT, newFilePath),
      uploadedAt: new Date(),
    };

    // Returns the profile as it was, so we know which old file to remove
    const previous = await Profile.findOneAndUpdate(
      { user: req.user._id },
      { $set: { resume }, $setOnInsert: { user: req.user._id } },
      { upsert: true, returnDocument: "before", setDefaultsOnInsert: true }
    );

    if (previous && previous.resume && previous.resume.path) {
      await removeFile(resolveResumePath(previous.resume.path));
    }

    res.status(200).json({
      success: true,
      message: "Resume uploaded successfully",
      resume: { fileName: resume.fileName, uploadedAt: resume.uploadedAt },
    });
  } catch (error) {
    // Don't leave an orphaned file behind if the save failed
    if (newFilePath) await removeFile(newFilePath);

    console.error("UploadResume Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ─── GET /api/profile/resume ──────────────────────────────────
const downloadResume = async (req, res) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });

    if (!profile || !profile.resume || !profile.resume.path) {
      return res.status(404).json({
        success: false,
        message: "No resume uploaded",
      });
    }

    const absPath = resolveResumePath(profile.resume.path);

    // Only ever serve files from the resumes folder
    if (path.dirname(absPath) !== RESUME_DIR || !fs.existsSync(absPath)) {
      return res.status(404).json({
        success: false,
        message: "Resume file not found",
      });
    }

    res.download(absPath, profile.resume.fileName, (error) => {
      if (error && !res.headersSent) {
        console.error("DownloadResume Error:", error.message);
        res.status(500).json({
          success: false,
          message: "Server error",
        });
      }
    });
  } catch (error) {
    console.error("DownloadResume Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

module.exports = { getProfile, updateProfile, uploadResume, downloadResume };
