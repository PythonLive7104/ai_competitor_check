import clsx from "clsx";
import type { ReactNode } from "react";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "rounded-xl border border-slate-200/80 bg-white/80 shadow-[var(--shadow-soft)] backdrop-blur-sm",
        "dark:border-slate-800 dark:bg-slate-950/70",
        className,
      )}
    >
      {children}
    </div>
  );
}
