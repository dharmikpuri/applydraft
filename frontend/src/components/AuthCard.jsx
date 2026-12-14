// Centered card used by the login and signup pages
const AuthCard = ({ title, subtitle, children, footer }) => (
  <div className="flex min-h-screen items-center justify-center px-4 py-12">
    <div className="w-full max-w-sm">
      <p className="mb-6 text-center text-xl font-semibold text-slate-900">ApplyDraft</p>
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <p className="mt-4 text-center text-sm text-slate-600">{footer}</p>}
    </div>
  </div>
);

export default AuthCard;
