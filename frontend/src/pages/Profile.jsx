import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../context/AuthContext";
import { Alert, Avatar, Button, Card, Skeleton } from "../components/ui";
import ProfileForm from "../components/profile/ProfileForm";
import ResumeCard from "../components/profile/ResumeCard";
import GmailCard from "../components/profile/GmailCard";
import SetupChecklist from "../components/profile/SetupChecklist";

const GMAIL_NOTICES = ["connected", "error"];

const Profile = () => {
  const { user } = useAuth();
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
      <div className="mb-8 overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(14,21,18,0.04)]">
        <div className="relative h-24 overflow-hidden bg-sand-soft">
          <div className="bg-grid absolute inset-0" />
          <div className="absolute -top-16 right-10 h-40 w-72 rounded-full bg-sand blur-3xl" aria-hidden="true" />
          <div className="absolute -bottom-20 left-1/3 h-32 w-64 rounded-full bg-sage/40 blur-3xl" aria-hidden="true" />
        </div>
        <div className="relative flex flex-wrap items-end justify-between gap-4 px-6 pb-5">
          <div className="flex items-start gap-4">
            <span className="-mt-7 rounded-full ring-4 ring-white">
              <Avatar name={user?.name} size="lg" />
            </span>
            <div className="pt-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-ink">{user?.name}</h1>
              <p className="text-sm text-muted">{user?.email}</p>
            </div>
          </div>
          <p className="max-w-sm text-sm text-muted">
            Every email is written from what you put here, so keep it specific and true.
          </p>
        </div>
      </div>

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
              <div className="space-y-4">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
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
