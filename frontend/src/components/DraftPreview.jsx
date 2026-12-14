// A static picture of what the app produces: a post goes in, a Gmail draft comes out.
// Sample data only (made-up company and person), used on the home and auth pages.

const PostSnippet = () => (
  <div className="w-64 rotate-[-4deg] rounded-md border border-line bg-white p-4 shadow-sm">
    <div className="flex items-center gap-2">
      <span className="h-7 w-7 rounded-full bg-paper-dark" aria-hidden="true" />
      <div className="space-y-1">
        <span className="block h-2 w-20 rounded bg-line-strong" />
        <span className="block h-1.5 w-28 rounded bg-line" />
      </div>
    </div>
    <p className="mt-3 text-[11px] font-medium text-ink">We&apos;re hiring: Backend Developer</p>
    <div className="mt-2 space-y-1.5" aria-hidden="true">
      <span className="block h-1.5 w-full rounded bg-line" />
      <span className="block h-1.5 w-5/6 rounded bg-line" />
      <span className="block h-1.5 w-4/6 rounded bg-line" />
    </div>
    <p className="mt-3 text-[11px] text-ink-soft">
      Send your CV to<br /><span className="marker font-mono">jobs@northwind.dev</span>
    </p>
  </div>
);

const HeaderRow = ({ label, children }) => (
  <div className="flex gap-3 border-b border-line py-2 text-[13px]">
    <span className="w-14 shrink-0 font-mono text-xs uppercase tracking-wider text-muted">
      {label}
    </span>
    <span className="min-w-0 truncate text-ink">{children}</span>
  </div>
);

const DraftCard = () => (
  <div className="w-full max-w-[24rem] rounded-lg border border-line bg-white shadow-[0_18px_40px_-24px_rgba(28,27,24,0.45)]">
    <div className="flex items-center justify-between border-b border-line px-5 py-3">
      <span className="font-serif text-base text-ink">New draft</span>
      <span className="rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
        In Gmail Drafts
      </span>
    </div>
    <div className="px-5">
      <HeaderRow label="To">jobs@northwind.dev</HeaderRow>
      <HeaderRow label="Subject">Backend Developer application - Asha Rao</HeaderRow>
    </div>
    <div className="space-y-3 px-5 py-4 text-[13px] leading-relaxed text-ink-soft">
      <p>Hi Northwind team,</p>
      <p>
        I&apos;m applying for the Backend Developer role. I build REST APIs with Node.js and
        MongoDB, most recently an order tracking service for a small store.
      </p>
      <p>
        Best,
        <br />
        Asha
      </p>
    </div>
    <div className="border-t border-line px-5 py-3">
      <span className="inline-flex items-center gap-2 rounded-md border border-line bg-paper px-2.5 py-1.5 text-xs text-ink-soft">
        <span className="rounded-sm bg-red-700 px-1 font-mono text-[9px] font-medium text-white">
          PDF
        </span>
        Asha_Rao_Resume.pdf
      </span>
    </div>
  </div>
);

const DraftPreview = () => (
  <div className="relative flex min-w-0 items-center justify-center sm:min-h-[26rem]">
    <div className="absolute left-0 top-2 hidden sm:block">
      <PostSnippet />
    </div>
    <div className="relative w-full sm:mt-24 sm:ml-44 sm:w-auto">
      <DraftCard />
    </div>
  </div>
);

export default DraftPreview;
