import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Logo from "../components/Logo";
import DraftPreview from "../components/DraftPreview";

const REPO_URL = "https://github.com/dharmikpuri/applydraft";

const STEPS = [
  {
    title: "Drop the post",
    text: "Upload a screenshot of a hiring post, or paste its text. The image is read in memory and thrown away.",
  },
  {
    title: "Check the details",
    text: "The contact email, company and role are filled in for you. OCR can misread a letter, so you get to fix anything first.",
  },
  {
    title: "Review it in Gmail",
    text: "A short email is written from your profile and resume, then saved to your Gmail Drafts with the resume attached.",
  },
];

const RULES = [
  ["It never sends anything.", "The email waits in your Drafts until you press Send yourself."],
  [
    "It doesn't make things up.",
    "The email only mentions skills and projects that are in your profile or resume.",
  ],
  [
    "It can't read your inbox.",
    "The only Gmail permission it asks for is creating drafts. You can disconnect at any time.",
  ],
];

const Home = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo to="/" />
        <nav className="flex items-center gap-2 text-sm">
          <a href="#how-it-works" className="hidden px-3 py-2 text-ink-soft hover:text-ink sm:inline">
            How it works
          </a>
          {user ? (
            <Link
              to="/new"
              className="rounded-md bg-ink px-4 py-2 font-medium text-paper hover:bg-ink-soft"
            >
              Open app
            </Link>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 text-ink-soft hover:text-ink">
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-md bg-ink px-4 py-2 font-medium text-paper hover:bg-ink-soft"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main>
        {/* ─── Hero ─────────────────────────────────────────── */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-muted">
              For people who apply over email
            </p>
            <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.1] text-ink sm:text-5xl lg:text-6xl">
              Turn a hiring post into a <span className="marker whitespace-nowrap">Gmail draft</span>, resume attached.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-soft">
              Drop in a screenshot of a LinkedIn post. ApplyDraft finds the contact email, company
              and role, writes a short email from your own profile, and leaves it in your Drafts.
              You read it, then you send it.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={user ? "/new" : "/signup"}
                className="rounded-md bg-accent px-5 py-3 text-sm font-medium text-white hover:bg-accent-dark"
              >
                {user ? "Start a new application" : "Create a free account"}
              </Link>
              {!user && (
                <Link to="/login" className="text-sm font-medium text-ink underline-offset-4 hover:underline">
                  I already have one
                </Link>
              )}
            </div>
          </div>

          <DraftPreview />
        </section>

        {/* ─── How it works ─────────────────────────────────── */}
        <section id="how-it-works" className="border-t border-line bg-white/60">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="max-w-md font-serif text-3xl font-medium text-ink">
              Three steps, and the last one is yours.
            </h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="border-t-2 border-ink pt-5">
                  <span className="font-mono text-sm text-muted">0{index + 1}</span>
                  <h3 className="mt-2 font-serif text-xl font-medium text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ─── Ground rules ─────────────────────────────────── */}
        <section className="border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-[1fr_1.4fr]">
            <h2 className="font-serif text-3xl font-medium text-ink">
              What it won&apos;t do on your behalf.
            </h2>
            <dl className="divide-y divide-line border-y border-line">
              {RULES.map(([title, text]) => (
                <div key={title} className="grid gap-1 py-5 sm:grid-cols-[14rem_1fr] sm:gap-6">
                  <dt className="font-medium text-ink">{title}</dt>
                  <dd className="text-sm leading-relaxed text-ink-soft">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ─── Closing ──────────────────────────────────────── */}
        <section className="border-t border-line bg-accent text-paper">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-14">
            <div>
              <h2 className="font-serif text-2xl font-medium">Set it up once.</h2>
              <p className="mt-1 text-sm text-paper/80">
                Your profile, your resume and a Gmail connection. About five minutes.
              </p>
            </div>
            <Link
              to={user ? "/profile" : "/signup"}
              className="rounded-md bg-paper px-5 py-3 text-sm font-medium text-ink hover:bg-white"
            >
              {user ? "Go to your profile" : "Get started"}
            </Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-muted">
        <span>ApplyDraft · a MERN project by Dharmik Puri Goswami</span>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-ink">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
};

export default Home;
