import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { getErrorMessage } from "../api/errors";
import { Alert, Button, Card, PageHeader } from "../components/ui";
import ProfileForm from "../components/profile/ProfileForm";
import ResumeCard from "../components/profile/ResumeCard";
import GmailCard from "../components/profile/GmailCard";
import SetupChecklist from "../components/profile/SetupChecklist";

const GMAIL_NOTICES = ["connected", "error"];

const Profile = () => {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [gmailConnected, setGmailConnected] = useState(null);

  // Google's redirect lands on /profile?gmail=connected|error
  const [searchParams, setSearchParams] = useSearchParams();
  const [gmailNotice, setGmailNotice] = useState(() => {
    const value = searchParams.get("gmail");
    return GMAIL_NOTICES.includes(value) ? value : null;
  });

  // Drop ?gmail from the URL once read, so a refresh doesn't show the message again
  useEffect(() => {
    if (!searchParams.has("gmail")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("gmail");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/profile")
      .then(({ data }) => {
        if (!cancelled) setProfile(data.profile);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(getErrorMessage(error, "Could not load your profile"));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setLoadError("");
    setAttempt((n) => n + 1);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Setup"
        title="Profile"
        description="Every email is written from what you put here, so keep it specific and true."
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div>
          {loadError ? (
            <Card>
              <div className="space-y-3">
                <Alert type="error">{loadError}</Alert>
                <Button variant="secondary" onClick={retry}>
                  Retry
                </Button>
              </div>
            </Card>
          ) : !profile ? (
            <Card>
              <p className="text-sm text-muted">Loading your profile…</p>
            </Card>
          ) : (
            <ProfileForm profile={profile} onSaved={setProfile} />
          )}
        </div>

        <div className="space-y-6 lg:sticky lg:top-8">
          <SetupChecklist profile={profile} gmailConnected={gmailConnected} />
          {profile && (
            <ResumeCard
              resume={profile.resume}
              onUploaded={(resume) => setProfile((current) => ({ ...current, resume }))}
            />
          )}
          <GmailCard
            notice={gmailNotice}
            onDismissNotice={() => setGmailNotice(null)}
            onStatusChange={setGmailConnected}
          />
        </div>
      </div>
    </div>
  );
};

export default Profile;
