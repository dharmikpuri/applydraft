const mongoose = require("mongoose");

const APPLICATION_STATUSES = ["draft", "saved_to_gmail"];

// The job post as the user confirmed it (after editing the extracted fields)
const jobPostSchema = new mongoose.Schema(
  {
    emails: {
      type: [String],
      default: [],
    },
    primaryEmail: {
      type: String,
      trim: true,
      default: "",
    },
    companyName: {
      type: String,
      trim: true,
      default: "",
    },
    jobRole: {
      type: String,
      trim: true,
      default: "",
    },
    text: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User is required"],
    },
    jobPost: {
      type: jobPostSchema,
      default: () => ({}),
    },
    subject: {
      type: String,
      required: [true, "Subject is required"],
      trim: true,
    },
    body: {
      type: String,
      required: [true, "Body is required"],
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: APPLICATION_STATUSES,
        message: "Status must be draft or saved_to_gmail",
      },
      default: "draft",
    },
    // Id of the latest draft saved to the user's Gmail (empty until then)
    gmailDraftId: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// History is always "this user's applications, newest first"
applicationSchema.index({ user: 1, createdAt: -1 });

const Application = mongoose.model("Application", applicationSchema);

module.exports = Application;
module.exports.APPLICATION_STATUSES = APPLICATION_STATUSES;
