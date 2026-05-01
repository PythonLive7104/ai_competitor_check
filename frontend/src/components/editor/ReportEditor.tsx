import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect } from "react";

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
  }),
  Placeholder.configure({ placeholder: "Start writing…" }),
];

export function ReportEditor({
  value,
  onChange,
  readOnly = false,
}: {
  value: Record<string, unknown>;
  onChange: (doc: Record<string, unknown>) => void;
  readOnly?: boolean;
}) {
  const editor = useEditor({
    editable: !readOnly,
    extensions,
    content: value?.type === "doc" ? value : { type: "doc", content: [] },
    editorProps: {
      attributes: {
        class:
          "max-w-none focus:outline-none min-h-[320px] px-3 py-3 text-sm leading-relaxed",
      },
    },
    onUpdate: ({ editor: ed }) => onChange(ed.getJSON() as Record<string, unknown>),
  });

  useEffect(() => {
    if (!editor) return;
    const cur = editor.getJSON() as Record<string, unknown>;
    if (JSON.stringify(cur) !== JSON.stringify(value)) {
      editor.commands.setContent(
        value?.type === "doc" ? value : { type: "doc", content: [] },
        { emitUpdate: false },
      );
    }
  }, [editor, value, readOnly]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40">
      <EditorContent editor={editor} />
    </div>
  );
}
