import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { ReportEditor } from "../components/editor/ReportEditor";
import { Card } from "../components/ui/Card";
import { publicReport } from "../services/reportService";

export function ShareReportPage() {
  const { publicId } = useParams();

  const { data, isError } = useQuery({
    queryKey: ["public-report", publicId],
    queryFn: () => publicReport(publicId!),
    enabled: Boolean(publicId),
  });

  const doc =
    (data?.content as Record<string, unknown> | undefined) ?? ({ type: "doc", content: [] } as Record<string, unknown>);

  if (isError) {
    return <div className="p-8 text-sm text-red-600">Report not found.</div>;
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Card className="p-6">
          <div className="text-xs uppercase tracking-wide text-slate-500">Read-only share</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{data.title}</h1>
          <p className="mt-1 text-xs text-slate-500">Updated {new Date(data.updated_at).toLocaleString()}</p>
          <div className="mt-6 opacity-95">
            <ReportEditor value={doc} onChange={() => {}} readOnly />
          </div>
        </Card>
      </div>
    </div>
  );
}
