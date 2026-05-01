import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { PageHeader } from "../../components/layout/PageHeader";
import { ReportEditor } from "../../components/editor/ReportEditor";
import { me, normalizeWebsiteUrl, patchMe } from "../../services/authService";
import { listCompetitors } from "../../services/competitorService";
import {
  exportPdfUrl,
  getAiStatus,
  listReports,
  postCompanyCoach,
  postPositioningComparisonReport,
  reportPublicShareUrl,
  type CompanyCoachAdvice,
} from "../../services/reportService";

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
        {value}
      </div>
      {hint ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </Card>
  );
}

function competitorLabel(id: number, competitors: { id: number; name: string }[]) {
  return competitors.find((c) => c.id === id)?.name ?? `Competitor #${id}`;
}

const actionBtnClass =
  "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600";

function ReportExportShareActions({
  reportId,
  publicId,
  copiedId,
  onCopy,
}: {
  reportId: number;
  publicId: string;
  copiedId: number | null;
  onCopy: (id: number, pub: string) => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
      <button
        type="button"
        className={actionBtnClass}
        title="Download report as PDF"
        onClick={() => window.open(exportPdfUrl(reportId), "_blank", "noopener,noreferrer")}
      >
        PDF
      </button>
      <button
        type="button"
        className={actionBtnClass}
        title="Copy read-only share link"
        onClick={() => onCopy(reportId, publicId)}
      >
        {copiedId === reportId ? "Copied" : "Copy link"}
      </button>
      <button
        type="button"
        className={actionBtnClass}
        title="Open read-only shared view"
        onClick={() => window.open(reportPublicShareUrl(publicId), "_blank", "noopener,noreferrer")}
      >
        View
      </button>
    </div>
  );
}

function AdviceBlock({
  title,
  items,
}: {
  title: string;
  items: string[] | undefined;
}) {
  if (!items?.length) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title}
      </h3>
      <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-800 dark:text-slate-200">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

export function DashboardPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [competitorId, setCompetitorId] = useState("");
  const [companyUrl, setCompanyUrl] = useState("");
  const [coachAdvice, setCoachAdvice] = useState<CompanyCoachAdvice | null>(null);
  const [coachMeta, setCoachMeta] = useState<{ chars: number; nComp: number; model: string } | null>(null);
  const [vsCompetitorId, setVsCompetitorId] = useState("");
  const [insightDoc, setInsightDoc] = useState<Record<string, unknown> | null>(null);
  const [insightMeta, setInsightMeta] = useState<{
    model: string;
    yourChars: number;
    compChars: number;
    compName: string;
  } | null>(null);
  const [shareCopiedReportId, setShareCopiedReportId] = useState<number | null>(null);

  const { data: user } = useQuery({ queryKey: ["me"], queryFn: me });
  const { data: aiStatus } = useQuery({ queryKey: ["ai-status"], queryFn: getAiStatus });

  useEffect(() => {
    setCompanyUrl(user?.company_website_url ?? "");
  }, [user?.company_website_url]);

  const saveCompanyUrl = useMutation({
    mutationFn: () => patchMe({ company_website_url: companyUrl.trim() || "" }),
    onSuccess: (updated) => {
      qc.setQueryData(["me"], updated);
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });

  const coach = useMutation({
    mutationFn: (url?: string) => postCompanyCoach(url),
    onSuccess: (res) => {
      setCoachAdvice(res.advice);
      setCoachMeta({
        chars: res.your_site_chars,
        nComp: res.competitors_considered,
        model: res.openai_model,
      });
    },
  });

  const positioningInsight = useMutation({
    mutationFn: () =>
      postPositioningComparisonReport({
        competitor_id: Number(vsCompetitorId),
      }),
    onSuccess: (res) => {
      setInsightDoc((res.content as Record<string, unknown>) ?? { type: "doc", content: [] });
      setInsightMeta({
        model: res.openai_model,
        yourChars: res.your_site_chars,
        compChars: res.competitor_snapshot_chars,
        compName: res.competitor_name,
      });
    },
  });

  const { data: competitors = [] } = useQuery({
    queryKey: ["competitors"],
    queryFn: listCompetitors,
  });

  const { data: reports = [] } = useQuery({
    queryKey: ["reports", { search: search || null, competitor: competitorId || null }],
    queryFn: () =>
      listReports({
        search: search || undefined,
        competitor: competitorId || undefined,
      }),
  });

  const copyReportShareLink = async (reportId: number, publicId: string) => {
    try {
      await navigator.clipboard.writeText(reportPublicShareUrl(publicId));
      setShareCopiedReportId(reportId);
      window.setTimeout(() => setShareCopiedReportId(null), 2000);
    } catch {
      /* ignore */
    }
  };

  const stats = useMemo(() => {
    const snapshotTotal = competitors.reduce((acc, c) => acc + (c.snapshots?.length ?? 0), 0);
    return { snapshotTotal };
  }, [competitors]);

  const recent = useMemo(() => {
    return [...reports]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 6);
  }, [reports]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description="Track competitors, review reports, and open the editor in one place."
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/competitors">
              <Button variant="secondary" type="button">
                Manage competitors
              </Button>
            </Link>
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

      <Card className="space-y-4 p-6 ring-1 ring-indigo-500/15 dark:ring-indigo-400/20">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            AI insight: your site vs one competitor
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Report-style analysis (headings &amp; bullets) using your saved company URL and this competitor&apos;s latest homepage
            snapshot. Each run <span className="font-medium text-slate-600 dark:text-slate-300">replaces</span> the preview below—copy
            passages into a report manually if you need them in an editor.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Competitor to compare
            </label>
            <select
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              value={vsCompetitorId}
              onChange={(e) => {
                setVsCompetitorId(e.target.value);
                positioningInsight.reset();
                setInsightDoc(null);
                setInsightMeta(null);
              }}
            >
              <option value="">Select competitor…</option>
              {competitors.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={
              positioningInsight.isPending ||
              !aiStatus?.openai_configured ||
              !vsCompetitorId ||
              !(companyUrl.trim() || (user?.company_website_url ?? "").trim())
            }
            title={
              !(companyUrl.trim() || (user?.company_website_url ?? "").trim())
                ? "Save your company URL above first"
                : !vsCompetitorId
                  ? "Pick a competitor"
                  : undefined
            }
            onClick={() => {
              positioningInsight.mutate();
            }}
          >
            {positioningInsight.isPending ? "Generating…" : "Generate insight"}
          </Button>
        </div>
        {!aiStatus?.openai_configured ? (
          <p className="text-sm text-amber-800 dark:text-amber-200">
            Requires <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">OPENAI_API_KEY</code> in{" "}
            <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">backend/.env</code>.
          </p>
        ) : null}
        {positioningInsight.isError ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            {(positioningInsight.error as Error)?.message || "Request failed."}
          </p>
        ) : null}
        {insightMeta ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {insightMeta.compName}: {insightMeta.compChars.toLocaleString()} chars from snapshot · Your site:{" "}
            {insightMeta.yourChars.toLocaleString()} chars · {insightMeta.model}
          </p>
        ) : null}
        {insightDoc ? (
          <ReportEditor value={insightDoc} onChange={() => {}} readOnly />
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400">
            Insight preview will appear here after you generate.
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Your company website</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            We use this URL to scrape your homepage for AI tools on this page (coach and competitor comparison above).
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Company URL
            </label>
            <Input
              value={companyUrl}
              onChange={(e) => setCompanyUrl(e.target.value)}
              placeholder="https://yourcompany.com"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={saveCompanyUrl.isPending}
            onClick={() => saveCompanyUrl.mutate()}
          >
            {saveCompanyUrl.isPending ? "Saving…" : "Save company URL"}
          </Button>
          {saveCompanyUrl.isError ? (
            <p className="text-sm text-red-600 dark:text-red-400">
              {(saveCompanyUrl.error as Error)?.message || "Could not save URL."}
            </p>
          ) : null}
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">AI positioning coach</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compares your site copy to tracked competitors via OpenAI. Scrape competitors first for richer context.
          </p>
          {!aiStatus?.openai_configured ? (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              Add{" "}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">OPENAI_API_KEY</code> to{" "}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">backend/.env</code>.
            </p>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            disabled={
              coach.isPending ||
              !aiStatus?.openai_configured ||
              !(companyUrl.trim() || (user?.company_website_url ?? "").trim())
            }
            title={
              !(companyUrl.trim() || (user?.company_website_url ?? "").trim())
                ? "Enter and save a company URL (or type one in the field) first"
                : undefined
            }
            onClick={() => {
              coach.reset();
              const raw = companyUrl.trim() || (user?.company_website_url ?? "").trim();
              coach.mutate(raw ? normalizeWebsiteUrl(raw) : undefined);
            }}
          >
            {coach.isPending ? "Analyzing…" : "Get AI advice & suggestions"}
          </Button>
          {coach.isError ? (
            <p className="text-sm text-red-600 dark:text-red-400">
              {(coach.error as Error)?.message || "Request failed."}
            </p>
          ) : null}
          {coachMeta ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {coachMeta.chars.toLocaleString()} chars from your site · {coachMeta.nComp} competitor
              {coachMeta.nComp === 1 ? "" : "s"} · {coachMeta.model}
            </p>
          ) : null}
          {coachAdvice ? (
            <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              {coachAdvice.headline ? (
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{coachAdvice.headline}</h3>
              ) : null}
              {coachAdvice.summary ? (
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{coachAdvice.summary}</p>
              ) : null}
              <AdviceBlock title="Positioning tips" items={coachAdvice.positioning_tips} />
              <AdviceBlock title="Differentiation ideas" items={coachAdvice.differentiation_ideas} />
              <AdviceBlock title="Competitive watchouts" items={coachAdvice.competitive_watchouts} />
              <AdviceBlock title="Next actions" items={coachAdvice.next_actions} />
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Reports" value={reports.length} hint="Matching current filters" />
        <StatCard label="Competitors" value={competitors.length} hint="Monitored domains" />
        <StatCard label="Snapshots" value={stats.snapshotTotal} hint="Stored captures" />
      </div>

      {(stats.snapshotTotal > 0 || recent.length > 0) && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent activity</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Latest updates across your workspace.
            </p>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-2 px-5 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <Link
                  to={`/app/reports/${r.id}`}
                  className="min-w-0 flex-1 text-sm font-medium text-slate-900 transition-colors hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                >
                  <span className="block truncate">{r.title}</span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-500">
                    {new Date(r.updated_at).toLocaleString()}
                  </span>
                </Link>
                <ReportExportShareActions
                  reportId={r.id}
                  publicId={r.public_id}
                  copiedId={shareCopiedReportId}
                  onCopy={copyReportShareLink}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div>
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
          All reports
        </h2>
        <Card className="p-4">
          <div className="flex flex-wrap gap-3">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Search
              </label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title…"
              />
            </div>
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Competitor
              </label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                value={competitorId}
                onChange={(e) => setCompetitorId(e.target.value)}
              >
                <option value="">All competitors</option>
                {competitors.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        <div className="mt-4 grid gap-3">
          {reports.map((r) => (
            <Card key={r.id} className="p-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md dark:hover:shadow-slate-900/30">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <Link to={`/app/reports/${r.id}`} className="min-w-0 flex-1 group">
                  <div className="truncate font-medium text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                    {r.title}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {competitorLabel(r.competitor, competitors)} · Updated{" "}
                    {new Date(r.updated_at).toLocaleString()}
                  </div>
                </Link>
                <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                  <ReportExportShareActions
                    reportId={r.id}
                    publicId={r.public_id}
                    copiedId={shareCopiedReportId}
                    onCopy={copyReportShareLink}
                  />
                  <Link
                    to={`/app/reports/${r.id}`}
                    className="text-right text-xs font-medium text-indigo-600 dark:text-indigo-400"
                  >
                    Open editor →
                  </Link>
                </div>
              </div>
            </Card>
          ))}
          {!reports.length && (
            <Card className="p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No reports match your filters yet.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Add a competitor, capture a snapshot, then generate your first brief.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Link to="/app/competitors">
                  <Button variant="secondary" type="button">
                    Competitors
                  </Button>
                </Link>
                <Link to="/app/reports/new/blank">
                  <Button variant="secondary" type="button">
                    Blank report
                  </Button>
                </Link>
                <Link to="/app/reports/new">
                  <Button type="button">From snapshot</Button>
                </Link>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
