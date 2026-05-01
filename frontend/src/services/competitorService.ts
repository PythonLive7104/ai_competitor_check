import { apiFetch } from "./apiClient";

/** Summary row from list/detail API (full body via `fetchLatestCapture`). */
export type SnapshotSummary = {
  id: number;
  created_at: string;
  char_count: number;
  excerpt: string;
};

/** Full snapshot from refresh endpoint. */
export type Snapshot = {
  id: number;
  content: string;
  created_at: string;
};

export type Competitor = {
  id: number;
  name: string;
  website_url: string;
  created_at: string;
  updated_at: string;
  snapshots: SnapshotSummary[];
};

export type LatestCapture = {
  has_snapshot: boolean;
  snapshot_id: number | null;
  captured_at: string | null;
  content: string;
  char_count: number;
  website_url: string;
};

export function sortSnapshotsByDateDesc<T extends { created_at: string }>(snaps: T[]): T[] {
  return [...snaps].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export type SnapshotCompareResult = {
  messaging_diff: { kind: string; line: string }[];
  pricing_lines_baseline: string[];
  pricing_lines_current: string[];
  pricing_new_or_changed: string[];
  feature_lines_baseline: string[];
  feature_lines_current: string[];
  feature_candidates_new: string[];
  baseline_char_count: number;
  current_char_count: number;
  baseline_snapshot_id: number;
  current_snapshot_id: number;
  baseline_created_at: string;
  current_created_at: string;
};

export function compareSnapshots(competitorId: number, baselineSnapshotId: number, currentSnapshotId: number) {
  const q = new URLSearchParams({
    baseline_id: String(baselineSnapshotId),
    current_id: String(currentSnapshotId),
  });
  return apiFetch<SnapshotCompareResult>(
    `/competitors/${competitorId}/snapshots/compare/?${q}`,
  ) as Promise<SnapshotCompareResult>;
}

export async function listCompetitors() {
  const r = await apiFetch<Competitor[]>("/competitors/");
  return r ?? [];
}

export function fetchLatestCapture(competitorId: number) {
  return apiFetch<LatestCapture>(`/competitors/${competitorId}/latest-capture/`) as Promise<LatestCapture>;
}

export function createCompetitor(data: { name: string; website_url: string }) {
  return apiFetch<Competitor>("/competitors/", {
    method: "POST",
    body: JSON.stringify(data),
  }) as Promise<Competitor>;
}

export function refreshSnapshot(competitorId: number) {
  return apiFetch<Snapshot>(`/competitors/${competitorId}/refresh/`, {
    method: "POST",
    body: "{}",
  }) as Promise<Snapshot>;
}

export function updateCompetitor(
  id: number,
  data: Partial<Pick<Competitor, "name" | "website_url">>,
) {
  return apiFetch<Competitor>(`/competitors/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  }) as Promise<Competitor>;
}

export function deleteCompetitor(id: number) {
  return apiFetch(`/competitors/${id}/`, { method: "DELETE" });
}
