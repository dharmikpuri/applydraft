import { Link } from "react-router-dom";

// The three things an email needs before it can be drafted
const SetupChecklist = ({ profile, gmailConnected }) => {
  const items = [
    {
      label: "Profile details",
      done: Boolean(profile && (profile.headline || profile.skills?.length)),
    },
    { label: "Resume uploaded", done: Boolean(profile?.resume) },
    { label: "Gmail connected", done: gmailConnected === true },
  ];
  const doneCount = items.filter((item) => item.done).length;
  const ready = doneCount === items.length;

  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(14,21,18,0.04)]">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold text-ink">Ready to apply?</h2>
        <span className="font-mono text-xs text-muted">{doneCount}/3</span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-3 text-sm">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                item.done ? "border-sage-dark bg-sage-dark text-white" : "border-line-strong text-transparent"
              }`}
              aria-hidden="true"
            >
              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m2.5 6.2 2.2 2.2 4.8-4.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className={item.done ? "text-ink" : "text-muted"}>{item.label}</span>
            <span className="sr-only">{item.done ? "(done)" : "(not done)"}</span>
          </li>
        ))}
      </ul>

      {ready && (
        <Link
          to="/new"
          className="mt-5 block rounded-md bg-accent px-4 py-2 text-center text-sm font-medium text-white hover:bg-accent-dark"
        >
          Start a new application
        </Link>
      )}
    </section>
  );
};

export default SetupChecklist;
