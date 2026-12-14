import { AtSign, Inbox } from "lucide-react";
import Logo from "./Logo";
import { AppMockup, FloatingChip } from "./DraftPreview";

// Split screen for login and signup: the form on the left, the product on the right
const AuthCard = ({ title, subtitle, children, footer }) => (
  <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
    <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
      <Logo to="/" />

      <div className="flex flex-1 items-center">
        <div className="w-full max-w-sm py-12">
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-6 text-center text-sm text-muted">{footer}</p>}
        </div>
      </div>

      <p className="text-xs text-muted">
        Drafts only. ApplyDraft never sends an email for you.
      </p>
    </div>

    <aside className="relative hidden overflow-hidden border-l border-line bg-sand-soft lg:flex lg:flex-col lg:justify-center">
      <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]" />
      <div
        className="absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 rounded-full bg-sand blur-[110px]"
        aria-hidden="true"
      />

      <div className="relative px-14">
        <p className="text-sm font-medium text-accent">From post to draft in under a minute</p>
        <h2 className="mt-3 max-w-md text-3xl font-semibold leading-tight tracking-tight text-ink">
          Stop writing the same email from scratch.
        </h2>

        <div className="relative mt-10 origin-top-left scale-[0.92]">
          <AppMockup />
          <FloatingChip
            icon={AtSign}
            title="Contact found"
            text="jobs@northwind.dev"
            className="absolute -left-6 -top-6 animate-float"
          />
          <FloatingChip
            icon={Inbox}
            title="Saved to Gmail Drafts"
            text="Resume attached"
            className="absolute -bottom-6 right-4 animate-float-slow"
          />
        </div>
      </div>
    </aside>
  </div>
);

export default AuthCard;
