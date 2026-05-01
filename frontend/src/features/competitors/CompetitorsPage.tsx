import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { PageHeader } from "../../components/layout/PageHeader";
import {
  compareSnapshots,
  createCompetitor,
  deleteCompetitor,
  fetchLatestCapture,
  listCompetitors,
  refreshSnapshot,
  sortSnapshotsByDateDesc,
  updateCompetitor,
  type Competitor,
} from "../../services/competitorService";
import { getAiStatus } from "../../services/reportService";

/** Cap rendered characters in side panel for browser perf (full text still on server). */
const PANEL_DISPLAY_CAP = 200_000;

function previewMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  try {
    const j = JSON.parse(msg) as { detail?: string };
    if (typeof j.detail === "string") return j.detail;
  } catch {
    /* plain text */
  }
  return msg || "Something went wrong.";
}

export function CompetitorsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [editing, setEditing] = useState<Competitor | null>(null);
  const [editName, setEditName] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  /** Only opens when the user clicks “Full capture” — never on hover. */
  const [capturePanelId, setCapturePanelId] = useState<number | null>(null);
  /** Snapshot change detection (two captures per competitor). */
  const [cdCompetitorId, setCdCompetitorId] = useState<number | null>(null);
  const [cdBaselineId, setCdBaselineId] = useState("");
  const [cdCurrentId, setCdCurrentId] = useState("");

  const closePanel = useCallback(() => setCapturePanelId(null), []);

  const { data: competitors = [], isLoading } = useQuery({
    queryKey: ["competitors"],
    queryFn: listCompetitors,
  });

  const activeCompetitor = capturePanelId
    ? competitors.find((c) => c.id === capturePanelId)
    : undefined;

  const {
    data: captureData,
    isLoading: captureLoading,
    isError: captureError,
  } = useQuery({
    queryKey: ["competitor-latest-capture", capturePanelId],
    queryFn: () => fetchLatestCapture(capturePanelId!),
    enabled: capturePanelId != null,
  });

  const { data: aiStatus } = useQuery({
    queryKey: ["ai-status"],
    queryFn: getAiStatus,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["competitors"] });

  const add = useMutation({
    mutationFn: () => createCompetitor({ name, website_url: websiteUrl }),
    onSuccess: () => {
      setName("");
      setWebsiteUrl("");
      void invalidate();
    },
  });

  const refresh = useMutation({
    mutationFn: (id: number) => refreshSnapshot(id),
    onMutate: () => setScrapeError(null),
    onSuccess: (_, competitorId) => {
      void invalidate();
      void qc.invalidateQueries({ queryKey: ["competitor-latest-capture", competitorId] });
    },
    onError: (err) => setScrapeError(previewMessage(err)),
  });

  const patch = useMutation({
    mutationFn: () =>
      updateCompetitor(editing!.id, { name: editName, website_url: editUrl }),
    onSuccess: () => {
      setEditing(null);
      void invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => deleteCompetitor(id),
    onSuccess: (_, id) => {
      void invalidate();
      setCapturePanelId((p) => (p === id ? null : p));
      setCdCompetitorId((p) => (p === id ? null : p));
    },
  });

  const runCompare = useMutation({
    mutationFn: (args: { competitorId: number; baselineId: number; currentId: number }) =>
      compareSnapshots(args.competitorId, args.baselineId, args.currentId),
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && capturePanelId != null) closePanel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [capturePanelId, closePanel]);

  function startEdit(c: Competitor) {
    setEditing(c);
    setEditName(c.name);
    setEditUrl(c.website_url);
  }

  const panelBody = captureData?.content ?? "";
  const panelShown =
    panelBody.length > PANEL_DISPLAY_CAP
      ? `${panelBody.slice(0, PANEL_DISPLAY_CAP)}\n\n- Truncated in panel (${panelBody.length.toLocaleString()} characters on server) -`
      : panelBody;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Competitors"
        description={
          aiStatus?.openai_configured
            ? "Scrape stores homepage text for change detection (diff + pricing/feature heuristics) and for reports. OpenAI is optional for generated briefs."
            : "Scrape stores homepage text for change detection and reports. Add OPENAI_API_KEY for AI-written competitor briefs."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/reports/new/blank">
              <Button variant="secondary" type="button">
                Blank report
              </Button>
            </Link>
            <Link to="/app/reports/new">
              <Button type="button">Report from snapshot</Button>
            </Link>
          </div>
        }
      />

      <Card className="p-6">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Add competitor</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Saves the competitor, then <strong className="font-medium text-slate-700 dark:text-slate-300">auto-scrapes</strong> the
          homepage when possible. Use <strong className="font-medium text-slate-700 dark:text-slate-300">Scrape homepage now</strong>{" "}
          anytime for a fresh snapshot.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Name
            </label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Inc" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Website
            </label>
            <Input
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://example.com"
            />
          </div>
          <Button
            type="button"
            className="sm:mb-0.5"
            disabled={!name.trim() || !websiteUrl.trim() || add.isPending}
            onClick={() => add.mutate()}
          >
            {add.isPending ? "Adding…" : "Add"}
          </Button>
        </div>
      </Card>

      {scrapeError && (
        <Card className="border border-amber-500/50 bg-amber-50/80 p-4 dark:bg-amber-950/30">
          <p className="text-sm text-amber-900 dark:text-amber-100">{scrapeError}</p>
          <Button variant="ghost" type="button" className="mt-2 h-8 text-xs" onClick={() => setScrapeError(null)}>
            Dismiss
          </Button>
        </Card>
      )}

      {editing && (
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Edit competitor</h2>
            <Button variant="ghost" type="button" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Name
              </label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Website
              </label>
              <Input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} />
            </div>
          </div>
          <Button
            type="button"
            disabled={!editName.trim() || !editUrl.trim() || patch.isPending}
            onClick={() => patch.mutate()}
          >
            {patch.isPending ? "Saving…" : "Save changes"}
          </Button>
        </Card>
      )}

      <div>
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
          Your list
        </h2>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Each card includes a <strong className="font-medium text-slate-600 dark:text-slate-300">homepage text preview</strong> from
          the latest scrape. With <strong className="font-medium text-slate-600 dark:text-slate-300">two or more snapshots</strong>, use{" "}
          <strong className="font-medium text-slate-600 dark:text-slate-300">Change detection</strong> to highlight messaging diffs, pricing
          keywords, and launch/feature lines. Click <strong className="font-medium text-slate-600 dark:text-slate-300">Full capture</strong>{" "}
          for the full plain-text panel (Esc to close).
        </p>
        {isLoading ? (
          <Card className="p-8 text-center text-sm text-slate-500">Loading…</Card>
        ) : competitors.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            No competitors yet. Add one above to start monitoring.
          </Card>
        ) : (
          <div className="grid gap-3">
            {competitors.map((c) => {
              const sortedSnaps = sortSnapshotsByDateDesc(c.snapshots ?? []);
              const latest = sortedSnaps[0];
              const panelOpenForThis = capturePanelId === c.id;
              const cdOpen = cdCompetitorId === c.id;
              const canCompare = sortedSnaps.length >= 2;
              return (
                <div
                  key={c.id}
                  className={`relative rounded-xl transition-shadow ${
                    panelOpenForThis ? "ring-2 ring-indigo-500/45 dark:ring-indigo-400/40" : ""
                  }`}
                >
                  <Card className="p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-slate-900 dark:text-white">{c.name}</div>
                        <a
                          href={c.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block truncate text-sm text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {c.website_url}
                        </a>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>{sortedSnaps.length} snapshots</span>
                          {latest ? (
                            <span>Latest: {new Date(latest.created_at).toLocaleString()}</span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">
                              No scrape yet — run Scrape homepage now
                            </span>
                          )}
                          {latest && latest.char_count > 0 ? (
                            <span>{latest.char_count.toLocaleString()} chars stored</span>
                          ) : null}
                        </div>
                        {latest?.excerpt ? (
                          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/90 dark:border-slate-700 dark:bg-slate-900/50">
                            <div className="border-b border-slate-200 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                              Homepage text preview
                            </div>
                            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words p-3 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                              {latest.excerpt}
                            </p>
                          </div>
                        ) : latest && latest.char_count === 0 ? (
                          <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                            Latest snapshot is empty — try scraping again or check the URL.
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2 sm:shrink-0">
                        <Button
                          variant="secondary"
                          type="button"
                          disabled={!canCompare}
                          title={
                            canCompare
                              ? "Compare two captures: messaging diff, pricing & feature heuristics"
                              : "Need at least two snapshots — scrape again to create history"
                          }
                          onClick={() => {
                            if (!canCompare) return;
                            if (cdCompetitorId === c.id) {
                              setCdCompetitorId(null);
                              runCompare.reset();
                              return;
                            }
                            setCdCompetitorId(c.id);
                            const newer = sortedSnaps[0];
                            const older = sortedSnaps[1];
                            setCdCurrentId(newer ? String(newer.id) : "");
                            setCdBaselineId(older ? String(older.id) : "");
                            runCompare.reset();
                          }}
                        >
                          {cdOpen ? "Hide change detection" : "Change detection"}
                        </Button>
                        <Button
                          variant="secondary"
                          type="button"
                          onClick={() => setCapturePanelId((id) => (id === c.id ? null : c.id))}
                        >
                          {panelOpenForThis ? "Close capture" : "Full capture"}
                        </Button>
                        <Button
                          variant="secondary"
                          type="button"
                          disabled={refresh.isPending}
                          onClick={() => refresh.mutate(c.id)}
                        >
                          {refresh.isPending && refresh.variables === c.id
                            ? "Scraping…"
                            : "Scrape homepage now"}
                        </Button>
                        <Button variant="secondary" type="button" onClick={() => startEdit(c)}>
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          type="button"
                          className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Remove ${c.name}? Reports linked to this competitor may break.`,
                              )
                            ) {
                              remove.mutate(c.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                    {cdOpen ? (
                      <div className="mt-4 space-y-4 border-t border-slate-200 pt-4 dark:border-slate-700">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Baseline (older) snapshot
                            </label>
                            <select
                              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              value={cdBaselineId}
                              onChange={(e) => {
                                setCdBaselineId(e.target.value);
                                runCompare.reset();
                              }}
                            >
                              {sortedSnaps.map((s) => (
                                <option key={s.id} value={s.id}>
                                  #{s.id} · {new Date(s.created_at).toLocaleString()} ({s.char_count.toLocaleString()} chars)
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Current (newer) snapshot
                            </label>
                            <select
                              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              value={cdCurrentId}
                              onChange={(e) => {
                                setCdCurrentId(e.target.value);
                                runCompare.reset();
                              }}
                            >
                              {sortedSnaps.map((s) => (
                                <option key={s.id} value={s.id}>
                                  #{s.id} · {new Date(s.created_at).toLocaleString()} ({s.char_count.toLocaleString()} chars)
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          className="text-xs"
                          disabled={
                            runCompare.isPending ||
                            !cdBaselineId ||
                            !cdCurrentId ||
                            cdBaselineId === cdCurrentId
                          }
                          onClick={() =>
                            runCompare.mutate({
                              competitorId: c.id,
                              baselineId: Number(cdBaselineId),
                              currentId: Number(cdCurrentId),
                            })
                          }
                        >
                          {runCompare.isPending ? "Analyzing…" : "Run comparison"}
                        </Button>
                        {cdBaselineId && cdCurrentId && cdBaselineId === cdCurrentId ? (
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            Choose two different snapshots to compare.
                          </p>
                        ) : null}
                        {runCompare.isError ? (
                          <p className="text-xs text-red-600 dark:text-red-400">
                            {(runCompare.error as Error)?.message || "Comparison failed."}
                          </p>
                        ) : null}
                        {runCompare.isSuccess && runCompare.variables?.competitorId === c.id ? (
                          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/80 p-4 text-xs dark:border-slate-700 dark:bg-slate-900/40">
                            <div>
                              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Messaging changes (line diff)
                              </h4>
                              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto font-mono text-[11px] leading-snug">
                                {runCompare.data.messaging_diff.map((row, i) => (
                                  <li
                                    key={i}
                                    className={
                                      row.kind === "add"
                                        ? "border-l-2 border-emerald-500 pl-2 text-emerald-900 dark:text-emerald-200"
                                        : row.kind === "remove"
                                          ? "border-l-2 border-rose-500 pl-2 text-rose-900 dark:text-rose-200"
                                          : "border-l-2 border-slate-300 pl-2 text-slate-600 dark:text-slate-400"
                                    }
                                  >
                                    {row.kind === "add" ? "+ " : row.kind === "remove" ? "− " : ""}
                                    {row.line}
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div>
                                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                  Pricing (baseline → current)
                                </h4>
                                <p className="mt-1 text-[11px] text-slate-500">Keyword / currency heuristics</p>
                                <ul className="mt-2 list-inside list-disc space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                                  {runCompare.data.pricing_lines_baseline.length ? (
                                    runCompare.data.pricing_lines_baseline.map((line, i) => <li key={`p0-${i}`}>{line}</li>)
                                  ) : (
                                    <li className="text-slate-400">None detected</li>
                                  )}
                                </ul>
                                <ul className="mt-2 list-inside list-disc space-y-0.5 border-t border-slate-200 pt-2 text-[11px] text-slate-700 dark:border-slate-600 dark:text-slate-300">
                                  {runCompare.data.pricing_lines_current.length ? (
                                    runCompare.data.pricing_lines_current.map((line, i) => <li key={`p1-${i}`}>{line}</li>)
                                  ) : (
                                    <li className="text-slate-400">None detected</li>
                                  )}
                                </ul>
                                {runCompare.data.pricing_new_or_changed.length ? (
                                  <>
                                    <p className="mt-2 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                                      New / changed pricing lines (in current, not in baseline):
                                    </p>
                                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-amber-900 dark:text-amber-100">
                                      {runCompare.data.pricing_new_or_changed.map((line, i) => (
                                        <li key={`pn-${i}`}>{line}</li>
                                      ))}
                                    </ul>
                                  </>
                                ) : null}
                              </div>
                              <div>
                                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                  Features & launches (heuristic)
                                </h4>
                                <p className="mt-1 text-[11px] text-slate-500">Lines with launch / “new feature” style words</p>
                                <ul className="mt-2 max-h-32 overflow-y-auto list-inside list-disc space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                                  {runCompare.data.feature_candidates_new.length ? (
                                    runCompare.data.feature_candidates_new.map((line, i) => (
                                      <li key={`f-${i}`}>{line}</li>
                                    ))
                                  ) : (
                                    <li className="text-slate-400">No new candidate lines vs baseline</li>
                                  )}
                                </ul>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </Card>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {capturePanelId != null && (
        <>
          <button
            type="button"
            aria-label="Close capture panel"
            className="fixed inset-0 z-[90] bg-slate-950/25 backdrop-blur-[1px] dark:bg-black/40"
            onClick={closePanel}
          />
          <aside
            className="fixed right-0 top-14 z-[100] flex h-[calc(100vh-3.5rem)] w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-950 sm:w-[min(36rem,calc(100vw-2rem))]"
          >
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {activeCompetitor?.name ?? "Competitor"}
                </div>
                <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {captureData?.website_url ?? activeCompetitor?.website_url}
                </div>
              </div>
              <Button variant="ghost" type="button" className="shrink-0 text-xs" onClick={closePanel}>
                Close
              </Button>
            </div>
            <div className="shrink-0 border-b border-slate-100 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {captureLoading ? (
                "Loading capture…"
              ) : captureError ? (
                <span className="text-red-600 dark:text-red-400">Could not load capture.</span>
              ) : captureData?.has_snapshot && captureData.captured_at ? (
                <>
                  Snapshot #{captureData.snapshot_id} ·{" "}
                  {new Date(captureData.captured_at).toLocaleString()} ·{" "}
                  {captureData.char_count.toLocaleString()} characters
                </>
              ) : (
                "No snapshot on server — use Scrape homepage now."
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <pre className="h-full overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                {captureLoading
                  ? ""
                  : captureData?.has_snapshot
                    ? panelShown || "(empty body)"
                    : 'Run "Scrape homepage now" on this competitor to fetch homepage text. Scraping does not use OpenAI. If fetches fail, the site may block bots from your network.'}
              </pre>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
