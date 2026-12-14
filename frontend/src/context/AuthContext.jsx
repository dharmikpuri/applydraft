import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/axios";

const AuthContext = createContext(null);

const TOKEN_KEY = "token";

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  // "loading" while checking the stored token, "error" if the server couldn't be reached
  const [status, setStatus] = useState(() =>
    localStorage.getItem(TOKEN_KEY) ? "loading" : "ready"
  );

  const saveSession = (newToken, newUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
    setStatus("ready");
  };

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setStatus("ready");
  }, []);

  // Checks the stored token with /auth/me; a 401 logs out, anything else is a server problem.
  // `attempt` goes up on Retry, which runs the check again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Status is already "loading" when there is a token, "ready" when not
    if (!localStorage.getItem(TOKEN_KEY)) return;

    let cancelled = false;
    api
      .get("/auth/me")
      .then(({ data }) => {
        if (cancelled) return;
        setUser(data.user);
        setStatus("ready");
      })
      .catch((error) => {
        if (cancelled) return;
        if (error.response?.status === 401) {
          logout();
        } else {
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attempt, logout]);

  const retry = () => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  };

  // Both throw on failure so the page can show the server's message
  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    saveSession(data.token, data.user);
  };

  const signup = async (name, email, password) => {
    const { data } = await api.post("/auth/signup", { name, email, password });
    saveSession(data.token, data.user);
  };

  const value = { user, token, status, login, signup, logout, retry };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
