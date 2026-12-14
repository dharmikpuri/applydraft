import { Link } from "react-router-dom";

// Envelope mark + wordmark. `to` makes it a link. `dark` is for the dark hero.
export const LogoMark = ({ className = "h-7 w-7" }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#0f7a55" />
    <path d="M8 11.5h16v10a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 21.5v-10Z" fill="#fff" />
    <path
      d="m8.5 12 7.5 5.5 7.5-5.5"
      stroke="#0f7a55"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Logo = ({ to, dark = false }) => {
  const content = (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className={`text-[17px] font-semibold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
        ApplyDraft
      </span>
    </span>
  );

  return to ? (
    <Link to={to} className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      {content}
    </Link>
  ) : (
    content
  );
};

export default Logo;
