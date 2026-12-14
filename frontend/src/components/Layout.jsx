import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

const Layout = () => (
  <div className="min-h-screen">
    <Navbar />
    <main className="px-4 py-8 sm:px-8 lg:ml-64 lg:px-12 lg:py-12">
      <div className="mx-auto max-w-5xl">
        <Outlet />
      </div>
    </main>
  </div>
);

export default Layout;
