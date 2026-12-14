import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// Small shared building blocks so pages stay readable without a UI library

export const Card = ({ title, description, icon: Icon, actions, children, className = "" }) => (
  <section
    className={`rounded-xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(14,21,18,0.04)] ${className}`}
  >
    {(title || actions) && (
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {Icon && (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-ink-soft">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          <div>
            {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

// Page title block used at the top of every app page
export const PageHeader = ({ eyebrow, title, description, actions }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div>
      {eyebrow && (
        <p className="text-xs font-medium uppercase tracking-wider text-accent">{eyebrow}</p>
      )}
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h1>
      {description && <p className="mt-1.5 max-w-xl text-sm text-muted">{description}</p>}
    </div>
    {actions}
  </div>
);

const BUTTON_STYLES = {
  primary:
    "bg-ink text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-ink-soft disabled:bg-ink/40",
  accent:
    "bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-accent-dark disabled:bg-accent/40",
  secondary:
    "border border-line-strong bg-white text-ink shadow-[0_1px_2px_rgba(14,21,18,0.05)] hover:bg-paper disabled:text-muted",
  ghost: "text-ink-soft hover:bg-paper-dark hover:text-ink",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:text-red-300",
};

const BUTTON_SIZES = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-sm",
};

export const Button = ({
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed ${BUTTON_SIZES[size]} ${BUTTON_STYLES[variant]} ${className}`}
    {...props}
  >
    {loading ? (
      <>
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden="true"
        />
        {loadingText || "Please wait…"}
      </>
    ) : (
      children
    )}
  </button>
);

const FIELD_STYLES =
  "block w-full rounded-lg border bg-white py-2.5 text-sm text-ink shadow-[0_1px_2px_rgba(14,21,18,0.04)] placeholder:text-muted/60 focus:outline-none focus:ring-4 focus:ring-accent/10 disabled:bg-paper";

const fieldBorder = (error) =>
  error ? "border-red-400 focus:border-red-500" : "border-line-strong focus:border-accent";

const FieldWrapper = ({ id, label, hint, error, children }) => (
  <div>
    {label && (
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {hint && <span className="font-mono text-xs text-muted">{hint}</span>}
      </div>
    )}
    {children}
    {error && <p className="mt-1.5 text-sm text-red-700">{error}</p>}
  </div>
);

export const Input = ({ id, label, hint, error, icon: Icon, right, className = "", ...props }) => (
  <FieldWrapper id={id} label={label} hint={hint} error={error}>
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      )}
      <input
        id={id}
        aria-invalid={Boolean(error)}
        className={`${FIELD_STYLES} ${fieldBorder(error)} ${Icon ? "pl-9" : "pl-3"} ${right ? "pr-10" : "pr-3"} ${className}`}
        {...props}
      />
      {right && <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{right}</div>}
    </div>
  </FieldWrapper>
);

export const PasswordInput = (props) => {
  const [visible, setVisible] = useState(false);
  const Toggle = visible ? EyeOff : Eye;

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      right={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="rounded-md p-1.5 text-muted hover:bg-paper hover:text-ink"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          <Toggle className="h-4 w-4" aria-hidden="true" />
        </button>
      }
    />
  );
};

export const Textarea = ({ id, label, hint, error, className = "", ...props }) => (
  <FieldWrapper id={id} label={label} hint={hint} error={error}>
    <textarea
      id={id}
      aria-invalid={Boolean(error)}
      className={`${FIELD_STYLES} ${fieldBorder(error)} px-3 ${className}`}
      {...props}
    />
  </FieldWrapper>
);

const ALERT_STYLES = {
  error: "border-red-200 bg-red-50 text-red-800",
  success: "border-accent/20 bg-accent-soft text-accent-dark",
  info: "border-line bg-paper text-ink-soft",
};

export const Alert = ({ type = "info", children, onClose }) => (
  <div
    role={type === "error" ? "alert" : "status"}
    className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${ALERT_STYLES[type]}`}
  >
    <div>{children}</div>
    {onClose && (
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 text-xs font-medium underline-offset-2 hover:underline"
      >
        Dismiss
      </button>
    )}
  </div>
);

const BADGE_STYLES = {
  neutral: "border-line bg-paper text-ink-soft",
  success: "border-accent/20 bg-accent-soft text-accent-dark",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
};

export const Badge = ({ tone = "neutral", children }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${BADGE_STYLES[tone]}`}
  >
    {children}
  </span>
);

// Small status dot + label, e.g. "Connected" / "Not connected"
export const StatusDot = ({ on, children }) => (
  <span className="inline-flex items-center gap-2 text-sm text-ink-soft">
    <span className="relative flex h-2 w-2" aria-hidden="true">
      {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/40" />}
      <span className={`relative inline-flex h-2 w-2 rounded-full ${on ? "bg-accent" : "bg-line-strong"}`} />
    </span>
    {children}
  </span>
);

export const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse rounded-md bg-paper-dark ${className}`} aria-hidden="true" />
);

export const Avatar = ({ name = "", size = "md" }) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  const sizes = { sm: "h-8 w-8 text-xs", md: "h-9 w-9 text-sm", lg: "h-14 w-14 text-lg" };

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-dark font-semibold text-white ${sizes[size]}`}
      aria-hidden="true"
    >
      {initials || "?"}
    </span>
  );
};

export const EmptyState = ({ icon: Icon, title, text, action }) => (
  <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-white/60 px-6 py-14 text-center">
    {Icon && (
      <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-white shadow-sm">
        <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
      </span>
    )}
    <p className="mt-4 text-base font-semibold text-ink">{title}</p>
    {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);
