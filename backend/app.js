require("dotenv").config();

const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const profileRoutes = require("./routes/profileRoutes");
const jobPostRoutes = require("./routes/jobPostRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const gmailRoutes = require("./routes/gmailRoutes");

const app = express();

// ─── Middleware ───────────────────────────────────────────────
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

// ─── Routes ───────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "ApplyDraft API Running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/job-posts", jobPostRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/gmail", gmailRoutes);

// ─── 404 Handler ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ─── Global Error Handler ─────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Error:", err.message);

  const status = err.status || err.statusCode || 500;

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON in request body",
    });
  }

  // 4xx errors (e.g. bad JSON) are safe to show; never leak internals on a 500
  res.status(status).json({
    success: false,
    message: status < 500 ? err.message : "Server error",
  });
});

module.exports = app;
