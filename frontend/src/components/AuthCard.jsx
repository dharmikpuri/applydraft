import Logo from "./Logo";

// Split screen for login and signup: the form on the left, a reminder of the setup on the right
const SETUP = [
  ["Profile", "Headline, skills, links and a few projects."],
  ["Resume", "One PDF. It's attached to every draft."],
  ["Gmail", "Permission to create drafts, nothing more."],
];

const AuthCard = ({ title, subtitle, children, footer }) => (
  <div className="grid min-h-screen lg:grid-cols-2">
    <div className="flex flex-col px-6 py-8 sm:px-12">
      <Logo to="/" />

      <div className="flex flex-1 items-center">
        <div className="w-full max-w-sm py-12">
          <h1 className="font-serif text-3xl font-medium text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-6 text-sm text-ink-soft">{footer}</p>}
        </div>
      </div>
    </div>

    <aside className="hidden border-l border-line bg-paper-dark/60 lg:flex lg:items-center">
      <div className="mx-auto max-w-md px-12">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">What you set up, once</p>
        <ol className="mt-6 space-y-6">
          {SETUP.map(([name, text], index) => (
            <li key={name} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink font-mono text-sm text-ink">
                {index + 1}
              </span>
              <div>
                <p className="font-serif text-lg text-ink">{name}</p>
                <p className="text-sm text-ink-soft">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-10 border-t border-line-strong pt-6 text-sm leading-relaxed text-ink-soft">
          After that, every application is a screenshot, a quick check, and a draft waiting in
          Gmail.
        </p>
      </div>
    </aside>
  </div>
);

export default AuthCard;
