import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const FullPageMessage = ({ children }) => (
  <div className="flex min-h-screen items-center justify-center px-4">
    <div className="text-center text-slate-600">{children}</div>
  </div>
);

// Where to go after login: the page the user was sent away from, else New Application
// eslint-disable-next-line react/only-export-components
export const getRedirectPath = (location) => {
  const from = location.state?.from;
  return from?.pathname ? `${from.pathname}${from.search || ""}` : "/new";
};

// Shown while the stored token is checked, or when the server can't be reached
const AuthStatusScreen = () => {
  const { status, retry, logout } = useAuth();

  if (status === "loading") {
    return <FullPageMessage>Loading…</FullPageMessage>;
  }

  return (
    <FullPageMessage>
      <p className="font-medium text-slate-800">Couldn't reach the server</p>
      <p className="mt-1 text-sm">Check your connection and try again.</p>
      <div className="mt-4 flex justify-center gap-3">
        <button
          type="button"
          onClick={retry}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={logout}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Log out
        </button>
      </div>
    </FullPageMessage>
  );
};

// Only for logged-in users; others go to /login and come back afterwards
export const ProtectedRoute = () => {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status !== "ready") return <AuthStatusScreen />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <Outlet />;
};

// Only for logged-out users (login and signup pages)
export const GuestRoute = () => {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status !== "ready") return <AuthStatusScreen />;
  if (user) return <Navigate to={getRedirectPath(location)} replace />;
  return <Outlet />;
};

export default ProtectedRoute;
