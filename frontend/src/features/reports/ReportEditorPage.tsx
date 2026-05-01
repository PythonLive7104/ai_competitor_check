import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ReportEditor } from "../../components/editor/ReportEditor";
import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import {
  createVersion,
  exportPdfUrl,
  getReport,
  patchReport,
  reportPublicShareUrl,
} from "../../services/reportService";

export function ReportEditorPage() {
  const { id } = useParams();
  const rid = Number(id);
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [content, setContent] = useState<Record<string, unknown>>({ type: "doc", content: [] });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    hydrated.current = false;
  }, [rid]);

  const { data } = useQuery({
    queryKey: ["report", rid],
    queryFn: () => getReport(rid),
    enabled: Number.isFinite(rid),
  });

  useEffect(() => {
    if (!data) return;
    setTitle(data.title);
    setContent((data.content as Record<string, unknown>) ?? { type: "doc", content: [] });
    hydrated.current = true;
  }, [data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: async (full: { title: string; content: Record<string, unknown> }) => {
      await patchReport(rid, { title: full.title, content: full.content });
      await createVersion(rid, full.content);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["report", rid] }),
  });

  const queueSave = useCallback(() => {
    if (!Number.isFinite(rid)) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void save.mutate({ title, content });
    }, 5000);
  }, [save, title, content, rid]);

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    queueSave();
  }, [title, content, queueSave]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save.mutate({ title, content });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, title, content]);

  const shareUrl = data ? reportPublicShareUrl(data.public_id) : "";

  async function copyShareLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={title || data?.title || "Report"}
        description="TipTap editor with autosave. Sidebar lists saved content versions (each timed save). Export PDF or share a read-only link."
        action={
          <Link to="/app">
            <Button variant="secondary" type="button">
              All reports
            </Button>
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <Input
          className="text-lg font-semibold"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Report title"
        />
        <ReportEditor value={content} onChange={setContent} />
      </div>
      <div className="space-y-3">
        <Card className="space-y-3 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Export &amp; sharing
          </div>
          <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            PDF uses your latest saved content. The public link is read-only for anyone with the URL (no login).
          </p>
          <Button
            variant="secondary"
            className="w-full"
            type="button"
            onClick={() => window.open(exportPdfUrl(rid), "_blank", "noopener,noreferrer")}
          >
            Download PDF
          </Button>
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Public read-only link</div>
            <div className="break-all rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-slate-800 dark:bg-slate-900">
              {shareUrl || "—"}
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                type="button"
                disabled={!shareUrl}
                onClick={() => void copyShareLink()}
              >
                {shareCopied ? "Copied" : "Copy link"}
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                type="button"
                disabled={!shareUrl}
                onClick={() => window.open(shareUrl, "_blank", "noopener,noreferrer")}
              >
                Open
              </Button>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Version history
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Each autosave stores a recoverable copy of the document body.
          </p>
          <div className="mt-2 max-h-64 space-y-2 overflow-auto text-xs">
            {(data?.versions ?? []).map((v) => (
              <button
                key={v.id}
                type="button"
                className="w-full rounded-lg border border-slate-200 px-2 py-2 text-left hover:border-indigo-500 dark:border-slate-800"
                onClick={() => setContent(v.content as Record<string, unknown>)}
              >
                v{v.version_number} · {new Date(v.created_at).toLocaleString()}
              </button>
            ))}
            {!data?.versions?.length && (
              <p className="text-slate-500">Versions appear after timed saves (5s).</p>
            )}
          </div>
        </Card>
      </div>
      </div>
    </div>
  );
}
