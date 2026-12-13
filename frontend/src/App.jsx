import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { GuestRoute, ProtectedRoute } from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import Placeholder from "./pages/Placeholder";

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<GuestRoute />}></Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/new" element={<Placeholder title="New Application" />} />
              <Route path="/history" element={<Placeholder title="History" />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/new" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
