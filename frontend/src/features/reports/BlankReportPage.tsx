import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { createReport } from "../../services/reportService";
import { listCompetitors } from "../../services/competitorService";

const emptyDoc = { type: "doc", content: [] as unknown[] };

export function BlankReportPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [competitorId, setCompetitorId] = useState("");

  const { data: competitors = [], isLoading } = useQuery({
    queryKey: ["competitors"],
    queryFn: listCompetitors,
  });

  const create = useMutation({
    mutationFn: () =>
      createReport({
        title: title.trim() || "Untitled report",
        content: emptyDoc as Record<string, unknown>,
        competitor: Number(competitorId),
        source_snapshot: null,
      }),
    onSuccess: (report) => {
      void qc.invalidateQueries({ queryKey: ["reports"] });
      nav(`/app/reports/${report.id}`);
    },
  });

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        title="Blank report"
        description="Create an empty report with TipTap editing. Pick a competitor to attach (required). You can paste or write content from scratch, or use AI tools from the report editor."
        action={
          <Link to="/app/reports/new">
            <Button variant="secondary" type="button">
              Guided report from snapshot
            </Button>
          </Link>
        }
      />
      <Card className="space-y-4 p-6">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled report" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Competitor
          </label>
          <select
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={competitorId}
            onChange={(e) => setCompetitorId(e.target.value)}
            disabled={isLoading}
          >
            <option value="">Select competitor…</option>
            {competitors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {create.isError ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            {(create.error as Error)?.message || "Could not create report."}
          </p>
        ) : null}
        <Button
          type="button"
          disabled={!competitorId || create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? "Creating…" : "Create & open editor"}
        </Button>
      </Card>
    </div>
  );
}
