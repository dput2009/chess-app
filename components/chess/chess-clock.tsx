import { formatClock } from "@/lib/chess/clock";

export function ChessClock({ ms, running, show = true }: { ms: number; running: boolean; show?: boolean }) {
  if (!show) return null;
  const low = ms < 20_000;
  return (
    <div
      role="timer"
      aria-live="off"
      className={`min-w-[5.5rem] rounded-lg px-3 py-1.5 text-right font-mono text-xl font-semibold tabular transition ${
        running
          ? low
            ? "bg-danger text-white"
            : "bg-text text-ink"
          : low
            ? "bg-danger/15 text-danger"
            : "bg-surface-2 text-muted"
      }`}
    >
      {formatClock(ms)}
    </div>
  );
}
