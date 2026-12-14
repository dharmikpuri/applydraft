import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { History, ScanText } from "lucide-react";
import { AuthProvider } from "./context/AuthContext";
import { GuestRoute, ProtectedRoute } from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Placeholder from "./pages/Placeholder";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Profile from "./pages/Profile";

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route
                path="/new"
                element={
                  <Placeholder
                    icon={ScanText}
                    eyebrow="Apply"
                    title="New application"
                    description="Upload a job post screenshot or paste its text."
                  />
                }
              />
              <Route
                path="/history"
                element={
                  <Placeholder
                    icon={History}
                    eyebrow="Your drafts"
                    title="History"
                    description="Every email you've generated, newest first."
                  />
                }
              />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
