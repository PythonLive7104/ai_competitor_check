import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { LoginPage } from "./features/auth/LoginPage";
import { ProfilePage } from "./features/auth/ProfilePage";
import { RequireAuth } from "./features/auth/RequireAuth";
import { SignupPage } from "./features/auth/SignupPage";
import { CompetitorsPage } from "./features/competitors/CompetitorsPage";
import { DashboardPage } from "./features/reports/DashboardPage";
import { ReportEditorPage } from "./features/reports/ReportEditorPage";
import { BlankReportPage } from "./features/reports/BlankReportPage";
import { ReportWizardPage } from "./features/reports/ReportWizardPage";
import { MarketingPage } from "./pages/MarketingPage";
import { ShareReportPage } from "./pages/ShareReportPage";
import { useThemeStore } from "./store/themeStore";

const qc = new QueryClient();

function ThemeClassSync() {
  const dark = useThemeStore((s) => s.dark);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <ThemeClassSync />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MarketingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/share/report/:publicId" element={<ShareReportPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="competitors" element={<CompetitorsPage />} />
              <Route path="reports/new/blank" element={<BlankReportPage />} />
              <Route path="reports/new" element={<ReportWizardPage />} />
              <Route path="reports/:id" element={<ReportEditorPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
