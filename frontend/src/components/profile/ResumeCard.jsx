import { useRef, useState } from "react";
import api from "../../api/axios";
import { getErrorMessage } from "../../api/errors";
import { formatDate } from "../../utils/formatDate";
import { Download, FileText, Upload } from "lucide-react";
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
    <Card icon={FileText} title="Resume" description="PDF only, up to 2 MB. Attached to every Gmail draft.">
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {resume ? (
        <div className="flex items-center gap-3 rounded-lg border border-line bg-paper p-3">
          <span className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md bg-red-600 text-[10px] font-bold text-white shadow-sm">
            PDF
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{resume.fileName}</p>
            <p className="text-xs text-muted">Uploaded {formatDate(resume.uploadedAt)}</p>
          </div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="rounded-md p-2 text-muted hover:bg-white hover:text-ink disabled:opacity-50"
            aria-label="Download resume"
            title={downloading ? "Downloading…" : "Download"}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="flex w-full flex-col items-center rounded-lg border-2 border-dashed border-line-strong bg-paper/60 px-4 py-8 text-center transition-colors hover:border-accent hover:bg-accent-soft/40"
        >
          <Upload className="h-5 w-5 text-accent" aria-hidden="true" />
          <span className="mt-2 text-sm font-medium text-ink">
            {uploading ? "Uploading…" : "Upload your resume"}
          </span>
          <span className="mt-0.5 text-xs text-muted">PDF, up to 2 MB</span>
        </button>
      )}

      {resume && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-3 w-full"
          loading={uploading}
          loadingText="Uploading…"
          onClick={() => fileInput.current?.click()}
        >
          Replace PDF
        </Button>
      )}

      {result && (
        <div className="mt-4">
          <Alert type={result.type}>{result.message}</Alert>
        </div>
      )}
    </Card>
  );
};

export default ResumeCard;
