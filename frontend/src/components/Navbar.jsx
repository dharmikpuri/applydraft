import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Logo from "./Logo";

// Simple line icons, drawn inline so there's no icon library
const Icon = ({ name }) => {
  const paths = {
    new: "M12 5v14M5 12h14",
    history: "M12 8v4l2.5 2.5M3.05 11a9 9 0 1 1 .5 4M3 4v5h5",
    profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0",
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
};

const LINKS = [
  { to: "/new", label: "New application", icon: "new" },
  { to: "/history", label: "History", icon: "history" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
    isActive
      ? "bg-white font-medium text-ink shadow-[inset_2px_0_0_var(--color-accent)]"
      : "text-ink-soft hover:bg-white/60 hover:text-ink"
  }`;

// Sidebar on large screens, a compact top bar below that
const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-paper-dark/50 px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo to="/" />
        </div>

        <nav className="mt-10 space-y-1">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} className={linkClass}>
              <Icon name={link.icon} />
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto border-t border-line pt-4">
          {user && (
            <div className="px-3">
              <p className="truncate text-sm font-medium text-ink">{user.name}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full rounded-md px-3 py-2 text-left text-sm text-ink-soft hover:bg-white/60 hover:text-ink"
          >
            Log out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo to="/" />
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md px-3 py-1.5 text-sm text-ink-soft hover:bg-white"
          >
            Log out
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} className={linkClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
    </>
  );
};

export default Navbar;
