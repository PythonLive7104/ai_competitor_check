import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { me } from "../../services/authService";

export function RequireAuth() {
  const location = useLocation();
  const { data, isError, isPending } = useQuery({
    queryKey: ["me"],
    queryFn: me,
    retry: false,
  });
  if (isPending) {
    return <div className="p-10 text-sm text-slate-500">Loading…</div>;
  }

  if (isError || !data) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
