// Small shared building blocks so pages stay readable without a UI library

export const Card = ({ title, description, actions, children, className = "" }) => (
  <section className={`rounded-xl border border-slate-200 bg-white p-6 ${className}`}>
    {(title || actions) && (
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          {title && <h2 className="text-lg font-semibold text-slate-900">{title}</h2>}
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

const BUTTON_STYLES = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300",
  secondary:
    "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:text-slate-400",
  danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:text-red-300",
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
    className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
    {...props}
  >
    {loading ? loadingText || "Please wait…" : children}
  </button>
);

const FIELD_STYLES =
  "block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50";

const fieldBorder = (error) =>
  error ? "border-red-400 focus:border-red-400" : "border-slate-300 focus:border-indigo-500";

const FieldWrapper = ({ id, label, hint, error, children }) => (
  <div>
    {label && (
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-slate-700">
          {label}
        </label>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
    )}
    {children}
    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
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
  error: "border-red-200 bg-red-50 text-red-700",
  success: "border-green-200 bg-green-50 text-green-700",
  info: "border-slate-200 bg-slate-50 text-slate-700",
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
        className="text-xs font-medium underline-offset-2 hover:underline"
      >
        Dismiss
      </button>
    )}
  </div>
);
