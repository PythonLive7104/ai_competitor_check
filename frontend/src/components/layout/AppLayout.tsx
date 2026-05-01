import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button } from "../ui/Button";
import { logout, me } from "../../services/authService";
import { useThemeStore } from "../../store/themeStore";

const navClass = ({ isActive }: { isActive: boolean }) =>
  clsx(
    "rounded-lg px-3 py-2 text-sm transition-colors duration-150",
    isActive
      ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
  );

export function AppLayout() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { dark, toggle } = useThemeStore();

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: me,
  });

  const lo = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      qc.clear();
      nav("/login");
    },
  });

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-40 w-60 border-r border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="flex h-14 items-center border-b border-slate-200 px-4 dark:border-slate-800">
          <Link
            to="/"
            className="text-sm font-semibold tracking-tight text-indigo-600 transition-opacity hover:opacity-90 dark:text-indigo-400"
          >
            Compintel
          </Link>
        </div>
        <nav className="flex flex-col gap-1 p-3">
          <NavLink to="/app" end className={navClass}>
            Dashboard
          </NavLink>
          <NavLink to="/app/competitors" className={navClass}>
            Competitors
          </NavLink>
          <NavLink to="/app/reports/new" className={navClass}>
            New report
          </NavLink>
          <NavLink to="/app/profile" className={navClass}>
            Profile
          </NavLink>
        </nav>
        <div className="absolute bottom-0 left-0 right-0 space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="truncate text-xs text-slate-500">
            {user?.display_name ? `${user.display_name} · ` : ""}
            {user?.email}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" type="button" onClick={() => toggle()}>
              {dark ? "Light" : "Dark"}
            </Button>
            <Button variant="ghost" className="flex-1" type="button" onClick={() => lo.mutate()}>
              Log out
            </Button>
          </div>
        </div>
      </aside>
      <div className="ml-60 flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/80 px-6 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
          <NavLink
            to="/"
            className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
          >
            ← Marketing site
          </NavLink>
        </header>
        <main className="flex-1">
          <div className="mx-auto max-w-[1200px] px-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
