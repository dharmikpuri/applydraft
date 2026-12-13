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

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

module.exports = app;
