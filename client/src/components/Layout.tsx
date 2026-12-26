/**
 * @file Console frame: left sidebar with the sections, content on the right. On
 * narrow screens the sidebar becomes a top bar.
 *
 * Connected to: wraps every `/ops` route in `App`; uses `api` for log out.
 */
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { token } from "../api";

const SECTIONS: [string, string, string][] = [
  // [path, name, icon path]
  ["/ops", "Dashboard", "M4 13h6V4H4zm10 7h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"],
  ["/ops/conversations", "Conversations", "M4 5h16v11H9l-5 4z"],
  ["/ops/attention", "Needs attention", "M12 4l9 16H3zm0 6v4m0 3h.01"],
  ["/ops/deliveries", "Failed deliveries", "M3 7l9-4 9 4v10l-9 4-9-4zm0 0l9 4 9-4m-9 4v10"],
  ["/ops/lab", "Rescue Lab", "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"],
  ["/ops/brands", "Brand settings", "M4 7h10m4 0h2M4 17h4m4 0h8M14 4v6M8 14v6"],
];

export default function Layout() {
  const navigate = useNavigate();
  const logOut = () => {
    token.clear();
    navigate("/login");
  };

  return (
    <div className="min-h-dvh md:flex">
      <aside className="flex shrink-0 flex-col print:hidden bg-slate-900 text-slate-300 md:sticky md:top-0 md:h-dvh md:w-60">
        <div className="px-5 py-4">
          <p className="font-semibold text-white">NDR Pilot</p>
          <p className="text-xs text-slate-400">Delivery recovery console</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col">
          {SECTIONS.map(([path, name, icon]) => (
            <NavLink key={path} to={path} end={path === "/ops"}
              className={({ isActive }) =>
                `flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${isActive ? "bg-slate-700 font-medium text-white" : "hover:bg-slate-800"}`
              }>
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
                <path d={icon} />
              </svg>
              {name}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden space-y-2 border-t border-slate-800 p-5 text-sm md:block">
          <a href="/" className="block hover:text-white">Customer demo</a>
          <button onClick={logOut} className="hover:text-white">Log out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
