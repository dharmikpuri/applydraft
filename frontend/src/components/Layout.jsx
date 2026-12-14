import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

const Layout = () => (
  <div className="min-h-screen bg-paper">
    <Navbar />
    <main className="px-4 py-8 sm:px-8 lg:ml-64 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-6xl">
        <Outlet />
      </div>
    </main>
  </div>
);

export default Layout;
