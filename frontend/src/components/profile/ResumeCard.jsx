import { useRef, useState } from "react";
import api from "../../api/axios";
import { getErrorMessage } from "../../api/errors";
import { formatDate } from "../../utils/formatDate";
import { Alert, Button, Card } from "../ui";

// Same limits as POST /api/profile/resume
const MAX_RESUME_SIZE = 2 * 1024 * 1024;

// With responseType "blob", error bodies arrive as a Blob too; read the JSON message out of it
const getBlobErrorMessage = async (error, fallback) => {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      if (parsed?.message) return parsed.message;
    } catch {
      // not JSON; use the fallback
    }
    return fallback;
  }
  return getErrorMessage(error, fallback);
};

const ResumeCard = ({ resume, onUploaded }) => {
  const fileInput = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [result, setResult] = useState(null); // { type, message }

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still fires a change
    event.target.value = "";
    if (!file) return;

    setResult(null);
    if (file.type !== "application/pdf") {
      setResult({ type: "error", message: "Only PDF files are allowed" });
      return;
    }
    if (file.size > MAX_RESUME_SIZE) {
      setResult({ type: "error", message: "File too large. Maximum size is 2 MB" });
      return;
    }

    const formData = new FormData();
    formData.append("resume", file);

    setUploading(true);
    try {
      const { data } = await api.post("/profile/resume", formData);
      onUploaded(data.resume);
      setResult({ type: "success", message: "Resume uploaded." });
    } catch (error) {
      setResult({ type: "error", message: getErrorMessage(error, "Could not upload your resume") });
    } finally {
      setUploading(false);
    }
  };

  // The download needs the Bearer token, so it can't be a plain link: fetch it, then save it
  const handleDownload = async () => {
    setResult(null);
    setDownloading(true);
    try {
      const { data } = await api.get("/profile/resume", { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = resume?.fileName || "resume.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setResult({
        type: "error",
        message: await getBlobErrorMessage(error, "Could not download your resume"),
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Card title="Resume" description="PDF only, up to 2 MB. Attached to your Gmail drafts.">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {resume ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{resume.fileName}</p>
            <p className="text-sm text-slate-500">Uploaded {formatDate(resume.uploadedAt)}</p>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="mt-1 text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:text-slate-400"
            >
              {downloading ? "Downloading…" : "Download"}
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No resume uploaded.</p>
        )}

        <div>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <Button
            variant={resume ? "secondary" : "primary"}
            loading={uploading}
            loadingText="Uploading…"
            onClick={() => fileInput.current?.click()}
          >
            {resume ? "Replace PDF" : "Upload PDF"}
          </Button>
        </div>
      </div>

      {result && (
        <div className="mt-4">
          <Alert type={result.type}>{result.message}</Alert>
        </div>
      )}
    </Card>
  );
};

export default ResumeCard;
