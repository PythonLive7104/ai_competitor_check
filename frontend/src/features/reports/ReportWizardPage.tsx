import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { createCompetitor, listCompetitors, refreshSnapshot, sortSnapshotsByDateDesc } from "../../services/competitorService";
import { createReport, generateReport, getAiStatus } from "../../services/reportService";
import { useWizardStore } from "../../store/wizardStore";

export function ReportWizardPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const w = useWizardStore();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [useOpenAi, setUseOpenAi] = useState(true);

  const { data: competitors, refetch } = useQuery({
    queryKey: ["competitors"],
    queryFn: listCompetitors,
  });

  const { data: aiStatus } = useQuery({
    queryKey: ["ai-status"],
    queryFn: getAiStatus,
  });

  useEffect(() => {
    if (aiStatus?.openai_configured) setUseOpenAi(true);
  }, [aiStatus?.openai_configured]);

  const addComp = useMutation({
    mutationFn: () => createCompetitor({ name: newName, website_url: newUrl }),
    onSuccess: async (c) => {
      await qc.invalidateQueries({ queryKey: ["competitors"] });
      w.setField("competitorId", String(c.id));
      const sorted = sortSnapshotsByDateDesc(c.snapshots ?? []);
      const latest = sorted[0];
      if (latest) w.setField("snapshotId", String(latest.id));
      setNewName("");
      setNewUrl("");
    },
  });

  const scrapeMut = useMutation({
    mutationFn: (competitorId: number) => refreshSnapshot(competitorId),
    onSuccess: async (snap, competitorId) => {
      await qc.invalidateQueries({ queryKey: ["competitors"] });
      await refetch();
      if (String(competitorId) === w.competitorId) {
        w.setField("snapshotId", String(snap.id));
      }
    },
  });

  const comp = (competitors ?? []).find((c) => String(c.id) === w.competitorId);
  const snapshots = sortSnapshotsByDateDesc(comp?.snapshots ?? []);

  const scrapingThis = (id: number) =>
    scrapeMut.isPending && scrapeMut.variables === id;

  async function runGenerate() {
    setBusy(true);
    try {
      const c = (competitors ?? []).find((x) => String(x.id) === w.competitorId);
      const compName = c?.name ?? "Competitor";
      const prev = w.previousSnapshotId ? Number(w.previousSnapshotId) : undefined;
      const wantAi = useOpenAi && Boolean(aiStatus?.openai_configured);
      const g = await generateReport({
        competitor_id: Number(w.competitorId),
        snapshot_id: Number(w.snapshotId),
        previous_snapshot_id: prev,
        report_type: w.reportType,
        tone: w.tone,
        use_openai: wantAi,
      });
      const suffix = g.openai_used ? " — AI brief" : " — Heuristic brief";
      const report = await createReport({
        title: w.title || `${compName}${suffix}`,
        content: g.content as Record<string, unknown>,
        competitor: Number(w.competitorId),
        source_snapshot: Number(w.snapshotId),
      });
      await qc.invalidateQueries({ queryKey: ["reports"] });
      nav(`/app/reports/${report.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="New report"
        description="Guided flow: competitor → snapshot(s) → AI or heuristic brief. For an empty document, use Blank report. On Competitors, use Change detection for diff / pricing / feature highlights between captures."
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/reports/new/blank">
              <Button variant="secondary" type="button">
                Blank report
              </Button>
            </Link>
            <Button variant="secondary" type="button" onClick={() => nav("/app")}>
              Back to dashboard
            </Button>
          </div>
        }
      />

      <div className="flex gap-2 text-xs text-slate-500">
        {["Competitor", "Snapshot", "Configure", "Generate"].map((label, i) => (
          <button
            key={label}
            type="button"
            className={`rounded-full px-3 py-1 transition-colors ${
              step === i
                ? "bg-indigo-600 text-white"
                : "bg-slate-200/70 dark:bg-slate-800"
            }`}
            onClick={() => setStep(i)}
          >
            {i + 1}. {label}
          </button>
        ))}
      </div>

      {step === 0 && (
        <Card className="space-y-4 p-6">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Competitor
          </label>
          <select
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={w.competitorId}
            onChange={(e) => {
              w.setField("competitorId", e.target.value);
              const c = (competitors ?? []).find((x) => String(x.id) === e.target.value);
              const sorted = sortSnapshotsByDateDesc(c?.snapshots ?? []);
              const latest = sorted[0];
              w.setField("snapshotId", latest ? String(latest.id) : "");
            }}
          >
            <option value="">Select…</option>
            {(competitors ?? []).map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>

          {w.competitorId ? (
            <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/30 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Pull the latest homepage HTML into a new snapshot before you continue.
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={scrapeMut.isPending}
                onClick={() => scrapeMut.mutate(Number(w.competitorId))}
              >
                {scrapingThis(Number(w.competitorId)) ? "Scraping…" : "Scrape homepage now"}
              </Button>
            </div>
          ) : null}

          <div className="grid gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:grid-cols-2">
            <Input placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Input placeholder="https://…" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                disabled={!newName || !newUrl || addComp.isPending}
                onClick={() => addComp.mutate()}
              >
                Add competitor
              </Button>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="button" disabled={!w.competitorId} onClick={() => setStep(1)}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && comp && (
        <Card className="space-y-4 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm font-medium">{comp.name}</div>
            <Button
              type="button"
              variant="secondary"
              disabled={scrapeMut.isPending}
              onClick={() => scrapeMut.mutate(comp.id)}
            >
              {scrapingThis(comp.id) ? "Scraping homepage…" : "Scrape homepage now"}
            </Button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Downloads the current homepage, strips scripts/styles, and stores plain text for change detection and AI.
          </p>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Primary snapshot
          </label>
          <select
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={w.snapshotId}
            onChange={(e) => w.setField("snapshotId", e.target.value)}
          >
            {snapshots.length === 0 ? (
              <option value="">No snapshots — scrape above first</option>
            ) : null}
            {snapshots.map((s) => {
              const label =
                s.excerpt && s.excerpt.length > 0
                  ? `${new Date(s.created_at).toLocaleString()} — ${s.excerpt.length > 52 ? `${s.excerpt.slice(0, 52)}…` : s.excerpt}`
                  : `${new Date(s.created_at).toLocaleString()} — (empty capture)`;
              return (
                <option key={s.id} value={String(s.id)}>
                  {label}
                </option>
              );
            })}
          </select>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Compare with (optional)
          </label>
          <select
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={w.previousSnapshotId}
            onChange={(e) => w.setField("previousSnapshotId", e.target.value)}
          >
            <option value="">None</option>
            {snapshots
              .filter((s) => String(s.id) !== w.snapshotId)
              .map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {new Date(s.created_at).toLocaleString()}
                </option>
              ))}
          </select>
          <div className="flex justify-between">
            <Button type="button" variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="button" disabled={!w.snapshotId} onClick={() => setStep(2)}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4 p-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Title
            </label>
            <Input value={w.title} onChange={(e) => w.setField("title", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Report type
              </label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                value={w.reportType}
                onChange={(e) => w.setField("reportType", e.target.value as typeof w.reportType)}
              >
                <option value="weekly">Weekly summary</option>
                <option value="change">Change analysis</option>
                <option value="strategy">Strategic brief</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tone
              </label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                value={w.tone}
                onChange={(e) => w.setField("tone", e.target.value as typeof w.tone)}
              >
                <option value="formal">Formal</option>
                <option value="analytical">Analytical</option>
                <option value="executive">Executive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-between">
            <Button type="button" variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button type="button" onClick={() => setStep(3)}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="space-y-4 p-6">
          <div
            className={`rounded-lg border p-3 text-sm ${
              aiStatus?.openai_configured
                ? "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100"
                : "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-100"
            }`}
          >
            {aiStatus?.openai_configured ? (
              <p>
                <strong>OpenAI is active</strong> (model {aiStatus.openai_model}). Your API key is loaded on the
                server; check the option below to use it for this report.
              </p>
            ) : (
              <p>
                <strong>OpenAI is off.</strong> Add{" "}
                <code className="rounded bg-white/80 px-1 dark:bg-slate-900">OPENAI_API_KEY</code> to{" "}
                <code className="rounded bg-white/80 px-1 dark:bg-slate-900">backend/.env</code> and restart Django.
                Until then, generation uses the built-in heuristic only.
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              checked={useOpenAi}
              disabled={!aiStatus?.openai_configured}
              onChange={(e) => setUseOpenAi(e.target.checked)}
            />
            <span className="text-sm text-slate-700 dark:text-slate-300">
              <span className="font-medium text-slate-900 dark:text-white">Use OpenAI analysis</span> for this report
              (structured JSON brief, then editor). Uncheck for a quick heuristic-only draft.
            </span>
          </label>

          <p className="text-sm text-slate-600 dark:text-slate-300">
            {useOpenAi && aiStatus?.openai_configured
              ? "We’ll send your snapshot text to OpenAI and open the result in the editor."
              : "We’ll build the report from rules + keyword signals only (no API call)."}
          </p>
          <div className="flex justify-between">
            <Button type="button" variant="ghost" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button
              type="button"
              disabled={busy || !w.snapshotId || !w.competitorId}
              onClick={() => void runGenerate()}
            >
              {busy ? "Generating…" : "Generate & open editor"}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
