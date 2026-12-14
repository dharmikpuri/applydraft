// Small shared building blocks so pages stay readable without a UI library

export const Card = ({ title, description, actions, children, className = "" }) => (
  <section className={`rounded-lg border border-line bg-white p-6 ${className}`}>
    {(title || actions) && (
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          {title && <h2 className="font-serif text-xl font-medium text-ink">{title}</h2>}
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

// Page title block used at the top of every app page
export const PageHeader = ({ eyebrow, title, description, actions }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
    <div>
      {eyebrow && (
        <p className="font-mono text-xs uppercase tracking-widest text-muted">{eyebrow}</p>
      )}
      <h1 className="mt-1 font-serif text-3xl font-medium text-ink sm:text-4xl">{title}</h1>
      {description && <p className="mt-2 max-w-xl text-sm text-muted">{description}</p>}
    </div>
    {actions}
  </div>
);

const BUTTON_STYLES = {
  primary: "bg-ink text-paper hover:bg-ink-soft disabled:bg-ink/40",
  accent: "bg-accent text-white hover:bg-accent-dark disabled:bg-accent/40",
  secondary:
    "border border-line-strong bg-white text-ink hover:border-ink/40 hover:bg-paper disabled:text-muted",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:text-red-300",
};

export const Button = ({
  variant = "primary",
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
    className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
    {...props}
  >
    {loading ? loadingText || "Please wait…" : children}
  </button>
);

const FIELD_STYLES =
  "block w-full rounded-md border bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:bg-paper";

const fieldBorder = (error) =>
  error ? "border-red-400 focus:border-red-500" : "border-line-strong focus:border-accent";

const FieldWrapper = ({ id, label, hint, error, children }) => (
  <div>
    {label && (
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink-soft">
          {label}
        </label>
        {hint && <span className="font-mono text-xs text-muted">{hint}</span>}
      </div>
    )}
    {children}
    {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
  </div>
);

export const Input = ({ id, label, hint, error, className = "", ...props }) => (
  <FieldWrapper id={id} label={label} hint={hint} error={error}>
    <input
      id={id}
      aria-invalid={Boolean(error)}
      className={`${FIELD_STYLES} ${fieldBorder(error)} ${className}`}
      {...props}
    />
  </FieldWrapper>
);

export const Textarea = ({ id, label, hint, error, className = "", ...props }) => (
  <FieldWrapper id={id} label={label} hint={hint} error={error}>
    <textarea
      id={id}
      aria-invalid={Boolean(error)}
      className={`${FIELD_STYLES} ${fieldBorder(error)} ${className}`}
      {...props}
    />
  </FieldWrapper>
);

const ALERT_STYLES = {
  error: "border-red-600 bg-red-50 text-red-800",
  success: "border-accent bg-accent-soft text-accent-dark",
  info: "border-line-strong bg-paper text-ink-soft",
};

export const Alert = ({ type = "info", children, onClose }) => (
  <div
    role={type === "error" ? "alert" : "status"}
    className={`flex items-start justify-between gap-3 rounded-r-md border-l-2 px-4 py-3 text-sm ${ALERT_STYLES[type]}`}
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

// Small status dot + label, e.g. "Connected" / "Not connected"
export const StatusDot = ({ on, children }) => (
  <span className="inline-flex items-center gap-2 text-sm text-ink-soft">
    <span
      className={`h-2 w-2 rounded-full ${on ? "bg-accent" : "bg-line-strong"}`}
      aria-hidden="true"
    />
    {children}
  </span>
);
