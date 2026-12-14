import {
  AtSign,
  Briefcase,
  Building2,
  CircleCheck,
  FileText,
  History,
  LayoutDashboard,
  Paperclip,
  Plus,
  ScanText,
  UserRound,
} from "lucide-react";
import { LogoMark } from "./Logo";

// A picture of the real app: sidebar, the job post on the left, the draft on the right.
// Sample data only (made-up company and person).

const SideItem = ({ icon: Icon, label, active }) => (
  <div
    className={`flex items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-[11px] ${
      active ? "bg-white font-medium text-ink shadow-sm" : "text-muted"
    }`}
  >
    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    {label}
  </div>
);

const Field = ({ icon: Icon, label, value }) => (
  <div className="flex items-center gap-2 rounded-md border border-line bg-white px-2 py-1.5">
    <Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
    <span className="w-14 shrink-0 text-[10px] uppercase tracking-wide text-muted">{label}</span>
    <span className="truncate text-[11px] font-medium text-ink">{value}</span>
  </div>
);

export const AppMockup = () => (
  <div className="overflow-hidden rounded-xl border border-white/10 bg-white shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)] ring-1 ring-black/5">
    {/* window bar */}
    <div className="flex items-center gap-2 border-b border-line bg-paper px-4 py-2.5">
      <div className="flex gap-1.5" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
      </div>
      <div className="mx-auto rounded-md border border-line bg-white px-3 py-0.5 font-mono text-[10px] text-muted">
        applydraft.app/new
      </div>
    </div>

    <div className="grid grid-cols-[8.5rem_1fr] text-left">
      <aside className="hidden border-r border-line bg-paper/70 p-3 sm:block">
        <div className="mb-4 flex items-center gap-1.5">
          <LogoMark className="h-4 w-4" />
          <span className="text-[11px] font-semibold text-ink">ApplyDraft</span>
        </div>
        <div className="space-y-0.5">
          <SideItem icon={LayoutDashboard} label="Dashboard" />
          <SideItem icon={Plus} label="New application" active />
          <SideItem icon={History} label="History" />
          <SideItem icon={UserRound} label="Profile" />
        </div>
      </aside>

      <div className="col-span-2 grid gap-3 p-4 sm:col-span-1 md:grid-cols-2">
        {/* left: the post + extracted fields */}
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-lg border border-line bg-paper p-3">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-line-strong" />
              <div className="space-y-1">
                <span className="block h-1.5 w-16 rounded bg-line-strong" />
                <span className="block h-1 w-24 rounded bg-line" />
              </div>
            </div>
            <p className="mt-2 text-[11px] font-medium text-ink">We&apos;re hiring: Backend Developer</p>
            <div className="mt-1.5 space-y-1" aria-hidden="true">
              <span className="block h-1 w-full rounded bg-line" />
              <span className="block h-1 w-4/5 rounded bg-line" />
            </div>
            <p className="mt-2 text-[10px] text-ink-soft">
              CV to <span className="rounded bg-glow/40 px-1 font-mono">jobs@northwind.dev</span>
            </p>
            <span
              className="absolute inset-x-0 h-6 animate-scan bg-gradient-to-b from-transparent via-accent/15 to-transparent"
              aria-hidden="true"
            />
            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-medium text-accent shadow-sm">
              <ScanText className="h-3 w-3" aria-hidden="true" /> Reading
            </span>
          </div>
          <div className="space-y-1.5">
            <Field icon={AtSign} label="Email" value="jobs@northwind.dev" />
            <Field icon={Building2} label="Company" value="Northwind" />
            <Field icon={Briefcase} label="Role" value="Backend Developer" />
          </div>
        </div>

        {/* right: the draft */}
        <div className="flex flex-col rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="text-[11px] font-semibold text-ink">Draft</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-1.5 py-0.5 text-[9px] font-medium text-accent-dark">
              <CircleCheck className="h-3 w-3" aria-hidden="true" /> Saved to Gmail
            </span>
          </div>
          <div className="border-b border-line px-3 py-1.5 text-[10px] text-muted">
            Backend Developer application - Asha Rao
          </div>
          <div className="flex-1 space-y-2 px-3 py-2.5 text-[10.5px] leading-relaxed text-ink-soft">
            <p>Hi Northwind team,</p>
            <p>
              I&apos;m applying for the Backend Developer role. I build REST APIs with Node.js and
              MongoDB, most recently an order tracking service.
            </p>
            <p>Best, Asha</p>
          </div>
          <div className="border-t border-line px-3 py-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper px-2 py-1 text-[10px] text-ink-soft">
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              Asha_Rao_Resume.pdf
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
);

// Floating "notification" chips placed around the mockup
export const FloatingChip = ({ icon: Icon = FileText, title, text, className = "" }) => (
  <div
    className={`flex items-center gap-3 rounded-xl border border-white/10 bg-white/95 px-3.5 py-2.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)] backdrop-blur ${className}`}
  >
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
    <div className="text-left">
      <p className="text-xs font-semibold text-ink">{title}</p>
      <p className="text-[11px] text-muted">{text}</p>
    </div>
  </div>
);

export default AppMockup;
