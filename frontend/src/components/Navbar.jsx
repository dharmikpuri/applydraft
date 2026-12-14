import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { History, LayoutDashboard, LogOut, Menu, Plus, UserRound, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Logo from "./Logo";
import { Avatar } from "./ui";

const GROUPS = [
  {
    label: "Workspace",
    links: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/new", label: "New application", icon: Plus },
      { to: "/history", label: "History", icon: History },
    ],
  },
  {
    label: "Account",
    links: [{ to: "/profile", label: "Profile & setup", icon: UserRound }],
  },
];

const linkClass = ({ isActive }) =>
  `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
    isActive
      ? "bg-paper-dark font-medium text-ink"
      : "text-ink-soft hover:bg-paper hover:text-ink"
  }`;

const NavLinks = ({ onNavigate }) => (
  <nav className="space-y-6">
    {GROUPS.map((group) => (
      <div key={group.label}>
        <p className="px-3 text-[11px] font-medium uppercase tracking-wider text-muted">
          {group.label}
        </p>
        <div className="mt-2 space-y-0.5">
          {group.links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass} onClick={onNavigate}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </div>
      </div>
    ))}
  </nav>
);

const UserCard = ({ user, onLogout }) => (
  <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5">
    <Avatar name={user?.name} size="sm" />
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium text-ink">{user?.name}</p>
      <p className="truncate text-xs text-muted">{user?.email}</p>
    </div>
    <button
      type="button"
      onClick={onLogout}
      className="rounded-md p-1.5 text-muted hover:bg-paper hover:text-ink"
      aria-label="Log out"
      title="Log out"
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
);

// Sidebar on large screens, a top bar with a slide-down menu below that
const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-white px-4 py-5 lg:flex">
        <div className="px-2">
          <Logo to="/" />
        </div>

        <Link
          to="/new"
          className="mt-6 flex items-center justify-center gap-2 rounded-lg bg-ink px-3 py-2.5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-ink-soft"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New application
        </Link>

        <div className="mt-8 flex-1">
          <NavLinks />
        </div>

        <UserCard user={user} onLogout={handleLogout} />
      </aside>

      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo to="/" />
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="rounded-lg border border-line p-2 text-ink"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
        {menuOpen && (
          <div className="space-y-4 border-t border-line px-4 py-4">
            <NavLinks onNavigate={() => setMenuOpen(false)} />
            <UserCard user={user} onLogout={handleLogout} />
          </div>
        )}
      </header>
    </>
  );
};

export default Navbar;
