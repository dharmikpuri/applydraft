import { Link } from "react-router-dom";
import {
  ArrowRight,
  AtSign,
  Building2,
  Briefcase,
  CircleCheck,
  FileText,
  Inbox,
  KeyRound,
  Lock,
  MailCheck,
  PenLine,
  ScanText,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Logo from "../components/Logo";
import { AppMockup, FloatingChip } from "../components/DraftPreview";

const REPO_URL = "https://github.com/dharmikpuri/applydraft";

const WORKS_WITH = ["LinkedIn screenshots", "Pasted job posts", "PDF resumes", "Gmail Drafts", "Gemini"];

const STEPS = [
  {
    icon: ScanText,
    title: "Drop the post",
    text: "Upload a screenshot of a hiring post or paste its text. The image is read in memory and never stored.",
  },
  {
    icon: PenLine,
    title: "Check the details",
    text: "Email, company and role are filled in. OCR can misread a letter, so you confirm before anything is written.",
  },
  {
    icon: MailCheck,
    title: "Review it in Gmail",
    text: "A short email from your profile and resume lands in Gmail Drafts with the PDF attached. You press Send.",
  },
];

const FAQ = [
  [
    "Does ApplyDraft send emails for me?",
    "No. It only creates a draft in your Gmail. Nothing leaves your account until you open the draft and press Send.",
  ],
  [
    "What can it see in my Gmail?",
    "Nothing in your inbox. The only permission it asks for is gmail.compose, which lets it create drafts. You can disconnect at any time and the access is revoked at Google.",
  ],
  [
    "Will the email claim skills I don't have?",
    "The writer is told to use only the skills and projects in your profile and resume. If the job asks for something you don't list, it is left out.",
  ],
  [
    "Where are my screenshots kept?",
    "They aren't. Images are read in memory with OCR and dropped straight after. Only the text you approve is saved with the application.",
  ],
];

// ─── Small pieces for the feature grid ──────────────────────
const MiniField = ({ icon: Icon, label, value }) => (
  <div className="flex items-center gap-2.5 rounded-lg border border-line bg-white px-3 py-2 shadow-sm">
    <Icon className="h-4 w-4 text-accent" aria-hidden="true" />
    <span className="w-16 text-xs text-muted">{label}</span>
    <span className="truncate text-sm font-medium text-ink">{value}</span>
  </div>
);

const FeatureCard = ({ title, text, children, className = "" }) => (
  <div className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-white ${className}`}>
    <div className="relative flex-1 border-b border-line bg-paper bg-dots p-6">{children}</div>
    <div className="p-6">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
    </div>
  </div>
);

const Home = () => {
  const { user } = useAuth();
  const primaryTo = user ? "/dashboard" : "/signup";

  return (
    <div className="min-h-screen bg-white">
      {/* ─── Hero ─────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-paper">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        <div
          className="absolute -top-40 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-sand/70 blur-[120px]"
          aria-hidden="true"
        />
        <div
          className="absolute -right-40 top-72 h-80 w-[30rem] rounded-full bg-sage/30 blur-[110px]"
          aria-hidden="true"
        />

        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Logo to="/" />
          <nav className="flex items-center gap-1 text-sm">
            <a href="#how-it-works" className="hidden rounded-lg px-3 py-2 text-ink-soft hover:text-ink md:inline">
              How it works
            </a>
            <a href="#security" className="hidden rounded-lg px-3 py-2 text-ink-soft hover:text-ink md:inline">
              Security
            </a>
            <a href="#faq" className="hidden rounded-lg px-3 py-2 text-ink-soft hover:text-ink md:inline">
              FAQ
            </a>
            {user ? (
              <Link
                to="/dashboard"
                className="ml-2 rounded-lg bg-ink px-4 py-2 font-medium text-white hover:bg-ink-soft"
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="rounded-lg px-3 py-2 text-ink-soft hover:text-ink">
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="ml-1 rounded-lg bg-ink px-4 py-2 font-medium text-white hover:bg-ink-soft"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </header>

        <section className="relative mx-auto max-w-6xl px-6 pb-24 pt-14 text-center sm:pt-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-white/70 px-3 py-1 text-xs text-ink-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            Screenshot in. Gmail draft out.
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-6xl">
            Apply to jobs from a screenshot,{" "}
            <span className="marker">
              not a blank email.
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">
            ApplyDraft reads a hiring post, finds who to email, writes a short application from your
            own profile and resume, and saves it to your Gmail Drafts with the PDF attached.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={primaryTo}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-medium text-white shadow-[0_10px_30px_-12px_rgba(89,9,7,0.7)] hover:bg-accent-dark"
            >
              {user ? "Go to dashboard" : "Start for free"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#how-it-works"
              className="rounded-lg border border-line-strong bg-white px-5 py-3 text-sm font-medium text-ink hover:bg-paper-dark"
            >
              See how it works
            </a>
          </div>

          <div className="relative mx-auto mt-16 max-w-4xl">
            <AppMockup />
            <FloatingChip
              icon={AtSign}
              title="Contact found"
              text="jobs@northwind.dev"
              className="absolute -left-40 top-44 hidden animate-float xl:flex"
            />
            <FloatingChip
              icon={Inbox}
              title="Saved to Gmail Drafts"
              text="Resume attached"
              className="absolute -right-32 bottom-10 hidden animate-float-slow xl:flex"
            />
          </div>
        </section>
      </div>

      {/* ─── Works with ───────────────────────────────────── */}
      <section className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-7 text-sm text-muted">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-soft">Works with</span>
          {WORKS_WITH.map((item) => (
            <span key={item} className="inline-flex items-center gap-2">
              <CircleCheck className="h-4 w-4 text-sage-dark" aria-hidden="true" />
              {item}
            </span>
          ))}
        </div>
      </section>

      {/* ─── Features ─────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <p className="text-sm font-medium text-accent">What it does</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          The boring part of applying, done properly.
        </h2>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <FeatureCard
            title="Reads the post for you"
            text="OCR pulls the text out of a screenshot, then the contact email, company and role are picked out of it."
          >
            <div className="space-y-2">
              <MiniField icon={AtSign} label="Email" value="jobs@northwind.dev" />
              <MiniField icon={Building2} label="Company" value="Northwind" />
              <MiniField icon={Briefcase} label="Role" value="Backend Developer" />
            </div>
          </FeatureCard>

          <FeatureCard
            title="Writes like you, not like a bot"
            text="Short, plain emails built only from your own skills and projects. No stock lines, no invented experience."
          >
            <div className="rounded-lg border border-line bg-white p-4 text-[13px] leading-relaxed text-ink-soft shadow-sm">
              <p>Hi Northwind team,</p>
              <p className="mt-2">
                I&apos;m applying for the Backend Developer role. I build REST APIs with{" "}
                <mark className="rounded bg-sand px-1 text-ink">Node.js</mark> and{" "}
                <mark className="rounded bg-sand px-1 text-ink">MongoDB</mark>…
              </p>
            </div>
          </FeatureCard>

          <FeatureCard
            title="Lands in Gmail, ready to send"
            text="One click saves the email to your Drafts with your resume attached. You stay in control of Send."
          >
            <div className="space-y-2">
              {["Backend Developer - Northwind", "Frontend Engineer - Lumen", "Full-stack Intern - Orbit"].map(
                (subject, index) => (
                  <div
                    key={subject}
                    className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 shadow-sm"
                  >
                    <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                      Draft
                    </span>
                    <span className="truncate text-sm text-ink">{subject}</span>
                    {index === 0 && <FileText className="ml-auto h-4 w-4 text-muted" aria-hidden="true" />}
                  </div>
                ),
              )}
            </div>
          </FeatureCard>
        </div>
      </section>

      {/* ─── How it works ─────────────────────────────────── */}
      <section id="how-it-works" className="border-y border-line bg-paper">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-sm font-medium text-accent">How it works</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Three steps. You own the last one.
          </h2>
          <ol className="relative mt-14 grid gap-10 md:grid-cols-3">
            <span
              className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-line-strong to-transparent md:block"
              aria-hidden="true"
            />
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-white shadow-sm">
                  <step.icon className="h-5 w-5 text-accent" aria-hidden="true" />
                </span>
                <p className="mt-5 font-mono text-xs text-muted">Step {index + 1}</p>
                <h3 className="mt-1 text-lg font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── Security ─────────────────────────────────────── */}
      <section id="security" className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="text-sm font-medium text-accent">Security</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Built so you never have to trust it with Send.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted">
            ApplyDraft asks Google for the smallest permission that works, keeps your token
            encrypted, and throws your screenshots away as soon as they are read.
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {[
            [ShieldCheck, "Drafts-only access", "The gmail.compose scope. No reading, no sending."],
            [KeyRound, "Encrypted token", "Stored with AES-256-GCM and never sent to the browser."],
            [Lock, "Checked uploads", "Files are checked by their real bytes, not just the name."],
            [ScanText, "No stored images", "Screenshots live in memory only while they are read."],
          ].map(([Icon, title, text]) => (
            <li key={title} className="rounded-xl border border-line bg-white p-5 shadow-sm">
              <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ─── FAQ ──────────────────────────────────────────── */}
      <section id="faq" className="border-t border-line bg-paper">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-ink">Questions</h2>
          <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-white">
            {FAQ.map(([question, answer]) => (
              <details key={question} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink">
                  {question}
                  <span className="text-lg text-muted transition-transform group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Closing CTA ──────────────────────────────────── */}
      <section className="relative overflow-hidden border-t border-sand bg-sand-soft">
        <div
          className="absolute left-1/2 top-0 h-64 w-[40rem] -translate-x-1/2 rounded-full bg-sand blur-[100px]"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl px-6 py-20 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Your next application is one screenshot away.
          </h2>
          <p className="mt-3 text-ink-soft">Set up your profile, resume and Gmail once. About five minutes.</p>
          <Link
            to={primaryTo}
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-3 text-sm font-medium text-white hover:bg-ink-soft"
          >
            {user ? "Go to dashboard" : "Create your account"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className="bg-sand-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-sand px-6 py-6 text-sm text-muted">
          <span>© 2026 ApplyDraft · a MERN project by Dharmik Puri Goswami</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-ink">
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  );
};

export default Home;
