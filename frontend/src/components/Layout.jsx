import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

const Layout = () => (
  <div className="min-h-screen">
    <Navbar />
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Outlet />
    </main>
  </div>
);

export default Layout;
