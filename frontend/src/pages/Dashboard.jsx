import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CircleCheck,
  FileText,
  Inbox,
  MailCheck,
  PenLine,
  Plus,
  ScanText,
} from "lucide-react";
import api from "../api/axios";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/formatDate";
import { Alert, Badge, Card, EmptyState, Skeleton } from "../components/ui";

const DAY_MS = 24 * 60 * 60 * 1000;

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const StatCard = ({ icon: Icon, label, value, note, loading }) => (
  <div className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(14,21,18,0.04)]">
    <div className="flex items-center justify-between">
      <p className="text-sm text-muted">{label}</p>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sand-soft text-accent">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
    {loading ? (
      <Skeleton className="mt-3 h-8 w-16" />
    ) : (
      <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">{value}</p>
    )}
    <p className="mt-1 text-xs text-muted">{note}</p>
  </div>
);

const SetupStep = ({ done, title, text, to }) => (
  <li>
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-paper"
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
          done ? "border-sage-dark bg-sage-dark text-white" : "border-line-strong bg-white"
        }`}
        aria-hidden="true"
      >
        {done && <CircleCheck className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-medium ${done ? "text-muted line-through" : "text-ink"}`}>{title}</p>
        <p className="truncate text-xs text-muted">{text}</p>
      </div>
      {!done && <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />}
    </Link>
  </li>
);

const Dashboard = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null); // { applications, weekCount, profile, gmailConnected }
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get("/applications"), api.get("/profile"), api.get("/gmail/status")])
      .then(([applications, profile, gmail]) => {
        if (cancelled) return;
        const list = applications.data.applications || [];
        const now = Date.now();
        setData({
          applications: list,
          weekCount: list.filter((a) => now - new Date(a.createdAt).getTime() < 7 * DAY_MS).length,
          profile: profile.data.profile,
          gmailConnected: Boolean(gmail.data.connected),
        });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load your dashboard"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = !data && !error;
  const applications = data?.applications || [];
  const savedCount = applications.filter((a) => a.status === "saved_to_gmail").length;
  const weekCount = data?.weekCount || 0;

  const steps = [
    {
      title: "Fill in your profile",
      text: "Headline, skills and projects",
      to: "/profile",
      done: Boolean(data?.profile && (data.profile.headline || data.profile.skills?.length)),
    },
    {
      title: "Upload your resume",
      text: "One PDF, attached to every draft",
      to: "/profile",
      done: Boolean(data?.profile?.resume),
    },
    {
      title: "Connect Gmail",
      text: "Drafts-only permission",
      to: "/profile",
      done: Boolean(data?.gmailConnected),
    },
  ];
  const doneSteps = steps.filter((s) => s.done).length;
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{greeting()},</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {firstName || "there"}
          </h1>
        </div>
        <Link
          to="/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-accent-dark"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New application
        </Link>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={PenLine}
          label="Emails drafted"
          value={applications.length}
          note="All time"
          loading={loading}
        />
        <StatCard
          icon={Inbox}
          label="Saved to Gmail"
          value={savedCount}
          note="Waiting in your Drafts"
          loading={loading}
        />
        <StatCard icon={MailCheck} label="This week" value={weekCount} note="Last 7 days" loading={loading} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card
          title="Recent applications"
          description="Your latest drafts, newest first."
          actions={
            applications.length > 0 && (
              <Link to="/history" className="text-sm font-medium text-accent hover:text-accent-dark">
                View all
              </Link>
            )
          }
        >
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : applications.length === 0 ? (
            <EmptyState
              icon={ScanText}
              title="No applications yet"
              text="Drop in a screenshot of a hiring post and your first draft will show up here."
              action={
                <Link
                  to="/new"
                  className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-soft"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" /> Start one
                </Link>
              }
            />
          ) : (
            <div className="-mx-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-y border-line bg-paper text-xs uppercase tracking-wide text-muted">
                    <th className="px-6 py-2.5 font-medium">Company</th>
                    <th className="px-3 py-2.5 font-medium">Role</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-6 py-2.5 text-right font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {applications.slice(0, 6).map((app) => (
                    <tr key={app.id} className="hover:bg-paper/60">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper text-xs font-semibold text-ink-soft">
                            {(app.jobPost.companyName || "?")[0].toUpperCase()}
                          </span>
                          <span className="font-medium text-ink">
                            {app.jobPost.companyName || "Unknown company"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-ink-soft">{app.jobPost.jobRole || "—"}</td>
                      <td className="px-3 py-3">
                        {app.status === "saved_to_gmail" ? (
                          <Badge tone="success">In Gmail</Badge>
                        ) : (
                          <Badge>Draft</Badge>
                        )}
                      </td>
                      <td className="px-6 py-3 text-right text-muted">{formatDate(app.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card
            title="Setup"
            description={doneSteps === 3 ? "All set. Go apply." : `${doneSteps} of 3 done`}
          >
            <div className="-mx-3">
              <div className="mx-3 mb-3 h-1.5 overflow-hidden rounded-full bg-paper-dark">
                <div
                  className="h-full rounded-full bg-sage-dark transition-all"
                  style={{ width: `${(doneSteps / 3) * 100}%` }}
                />
              </div>
              {loading ? (
                <div className="space-y-2 px-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : (
                <ul>
                  {steps.map((step) => (
                    <SetupStep key={step.title} {...step} />
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <div className="relative overflow-hidden rounded-xl border border-sand bg-sand-soft p-6">
            <div
              className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sand blur-3xl"
              aria-hidden="true"
            />
            <FileText className="relative h-5 w-5 text-accent" aria-hidden="true" />
            <p className="relative mt-3 text-sm font-semibold text-ink">Tip: keep the screenshot tight</p>
            <p className="relative mt-1 text-sm text-ink-soft">
              Crop to the post itself. Less noise around it means the email and role are read more
              reliably.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
