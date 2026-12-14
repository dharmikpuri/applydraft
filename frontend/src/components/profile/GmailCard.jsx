import { useEffect, useState } from "react";
import api from "../../api/axios";
import { getErrorMessage } from "../../api/errors";
import { formatDate } from "../../utils/formatDate";
import { Inbox, ShieldCheck } from "lucide-react";
import { Alert, Button, Card, StatusDot } from "../ui";

// `notice` is the outcome Google's redirect brought back (?gmail=connected|error)
const GmailCard = ({ notice, onDismissNotice, onStatusChange }) => {
  const [status, setStatus] = useState(null); // { connected, connectedAt }
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [actionError, setActionError] = useState("");

  // Lets the page's setup checklist know whether Gmail is ready
  useEffect(() => {
    if (status && onStatusChange) onStatusChange(status.connected);
  }, [status, onStatusChange]);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/gmail/status")
      .then(({ data }) => {
        if (cancelled) return;
        setStatus({ connected: data.connected, connectedAt: data.connectedAt });
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(getErrorMessage(error, "Could not load Gmail status"));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reloadStatus = () => {
    setStatus(null);
    setLoadError("");
    setAttempt((n) => n + 1);
  };

  // The server sets a one-time cookie for the OAuth callback, so the browser must keep it
  const handleConnect = async () => {
    setActionError("");
    setConnecting(true);
    try {
      const { data } = await api.get("/gmail/connect", { withCredentials: true });
      if (typeof data.url !== "string" || !data.url) throw new Error("No consent URL");
      // Stay in the "connecting" state while the browser leaves for Google
      window.location.assign(data.url);
    } catch (error) {
      setActionError(getErrorMessage(error, "Could not start the Gmail connection"));
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setActionError("");
    setDisconnecting(true);
    try {
      await api.delete("/gmail/disconnect");
      setStatus({ connected: false, connectedAt: null });
      onDismissNotice();
    } catch (error) {
      setActionError(getErrorMessage(error, "Could not disconnect Gmail"));
    } finally {
      setDisconnecting(false);
    }
  };

  let body;
  if (loadError) {
    body = (
      <div className="space-y-3">
        <Alert type="error">{loadError}</Alert>
        <Button variant="secondary" onClick={reloadStatus}>
          Retry
        </Button>
      </div>
    );
  } else if (!status) {
    body = <p className="text-sm text-muted">Loading Gmail status…</p>;
  } else {
    body = (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-line bg-paper px-3 py-2.5">
          <StatusDot on={status.connected}>
            {status.connected
              ? status.connectedAt
                ? `Connected since ${formatDate(status.connectedAt)}`
                : "Connected"
              : "Not connected"}
          </StatusDot>
          <ShieldCheck className="h-4 w-4 text-muted" aria-label="Drafts-only permission" />
        </div>

        {status.connected ? (
          <Button
            variant="danger"
            className="w-full"
            loading={disconnecting}
            loadingText="Disconnecting…"
            onClick={handleDisconnect}
          >
            Disconnect
          </Button>
        ) : (
          <Button
            variant="accent"
            className="w-full"
            loading={connecting}
            loadingText="Redirecting to Google…"
            onClick={handleConnect}
          >
            Connect Gmail
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card icon={Inbox} title="Gmail" description="Drafts-only access. Nothing is ever sent for you.">
      <div className="space-y-4">
        {notice === "connected" && (
          <Alert type="success" onClose={onDismissNotice}>
            Gmail connected. You can now save drafts to Gmail.
          </Alert>
        )}
        {notice === "error" && (
          <Alert type="error" onClose={onDismissNotice}>
            Couldn't connect Gmail. Please try again.
          </Alert>
        )}
        {body}
        {actionError && <Alert type="error">{actionError}</Alert>}
      </div>
    </Card>
  );
};

export default GmailCard;
