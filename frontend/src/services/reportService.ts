import { API_BASE, apiFetch } from "./apiClient";

export type Report = {
  id: number;
  title: string;
  content: Record<string, unknown>;
  public_id: string;
  competitor: number;
  source_snapshot: number | null;
  created_at: string;
  updated_at: string;
  versions?: ReportVersion[];
};

export type ReportVersion = {
  id: number;
  content: Record<string, unknown>;
  version_number: number;
  created_at: string;
};

export async function listReports(params?: { competitor?: string; search?: string }) {
  const q = new URLSearchParams();
  if (params?.competitor) q.set("competitor", params.competitor);
  if (params?.search) q.set("search", params.search);
  const suffix = q.toString() ? `?${q}` : "";
  const r = await apiFetch<Report[]>(`/reports/${suffix}`);
  return r ?? [];
}

export function getReport(id: number) {
  return apiFetch<Report>(`/reports/${id}/`);
}

export function createReport(data: {
  title: string;
  content: Record<string, unknown>;
  competitor: number;
  source_snapshot?: number | null;
}) {
  return apiFetch<Report>("/reports/", {
    method: "POST",
    body: JSON.stringify(data),
  }) as Promise<Report>;
}

export function patchReport(
  id: number,
  data: Partial<{ title: string; content: Record<string, unknown>; competitor: number }>,
) {
  return apiFetch<Report>(`/reports/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  }) as Promise<Report>;
}

export function listVersions(reportId: number) {
  return apiFetch<ReportVersion[]>(`/reports/${reportId}/versions/`);
}

export function createVersion(reportId: number, content: Record<string, unknown>) {
  return apiFetch<ReportVersion>(`/reports/${reportId}/versions/`, {
    method: "POST",
    body: JSON.stringify({ content }),
  }) as Promise<ReportVersion>;
}

export type AiStatus = {
  openai_configured: boolean;
  openai_model: string | null;
};

export async function getAiStatus() {
  return apiFetch<AiStatus>("/ai/status/") as Promise<AiStatus>;
}

export function generateReport(body: {
  competitor_id: number;
  snapshot_id: number;
  previous_snapshot_id?: number | null;
  report_type: "weekly" | "change" | "strategy";
  tone: "formal" | "analytical" | "executive";
  use_openai?: boolean;
}) {
  return apiFetch<{ content: Record<string, unknown>; openai_used: boolean }>("/ai/generate-report/", {
    method: "POST",
    body: JSON.stringify(body),
  }) as Promise<{ content: Record<string, unknown>; openai_used: boolean }>;
}

export type CompanyCoachAdvice = {
  headline?: string;
  summary?: string;
  positioning_tips?: string[];
  differentiation_ideas?: string[];
  competitive_watchouts?: string[];
  next_actions?: string[];
};

export function postCompanyCoach(websiteUrl?: string) {
  const body =
    websiteUrl && websiteUrl.trim()
      ? JSON.stringify({ website_url: websiteUrl.trim() })
      : "{}";
  return apiFetch<{
    advice: CompanyCoachAdvice;
    your_site_chars: number;
    competitors_considered: number;
    openai_model: string;
  }>("/ai/company-coach/", {
    method: "POST",
    body,
  }) as Promise<{
    advice: CompanyCoachAdvice;
    your_site_chars: number;
    competitors_considered: number;
    openai_model: string;
  }>;
}

export function postPositioningComparisonReport(body: {
  competitor_id: number;
  website_url?: string;
}) {
  return apiFetch<{
    content: Record<string, unknown>;
    openai_model: string;
    your_site_chars: number;
    competitor_snapshot_chars: number;
    competitor_name: string;
  }>("/ai/comparison-report/", {
    method: "POST",
    body: JSON.stringify(body),
  }) as Promise<{
    content: Record<string, unknown>;
    openai_model: string;
    your_site_chars: number;
    competitor_snapshot_chars: number;
    competitor_name: string;
  }>;
}

export function publicReport(publicId: string) {
  return apiFetch<{ title: string; content: Record<string, unknown>; updated_at: string }>(
    `/share/${publicId}/`,
  ) as Promise<{ title: string; content: Record<string, unknown>; updated_at: string }>;
}

export function exportPdfUrl(reportId: number) {
  return `${API_BASE}/reports/${reportId}/export/pdf/`;
}

/** Full URL to the read-only share page (frontend route). */
export function reportPublicShareUrl(publicId: string) {
  const path = `/share/report/${publicId}`;
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}
