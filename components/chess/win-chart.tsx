"use client";

import { useRef, useState } from "react";
import { MOVE_CLASS, formatEval, type Eval, type GameReview } from "@/lib/analysis/accuracy";
import { MARK_COLOR } from "@/lib/analysis/colors";

interface Props {
  review: GameReview;
  evals: Eval[];
  sans: string[];
  ply: number;
  onSelectPly: (ply: number) => void;
}

/** "12. Nf3" (Putih) atau "12… Nf6" (Hitam). */
export const moveLabel = (ply: number, san: string) => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "." : "…"} ${san}`;

/**
 * Peluang menang Putih per langkah (satu seri). Sentuh/geser untuk berpindah langkah.
 * Garis digambar di SVG yang direntangkan; titik & tooltip memakai HTML supaya tidak ikut gepeng.
 */
export function WinChart({ review, evals, sans, ply, onSelectPly }: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const last = review.wins.length - 1;
  const x = (p: number) => (p / last) * 100;
  const points = review.wins.map((w, p) => `${x(p).toFixed(3)},${(100 - w).toFixed(3)}`);

  const plyAt = (clientX: number) => {
    const box = plot.current!.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * last);
  };

  const marks = review.moves.filter((m) => m.cls === "blunder" || m.cls === "mistake" || m.cls === "inaccuracy");
  const tip = hover === null ? null : { ply: hover, win: review.wins[hover], move: hover > 0 ? review.moves[hover - 1] : null };

  return (
    <figure className="select-none">
      <figcaption className="mb-1.5 text-xs text-muted">Peluang menang Putih per langkah</figcaption>
      <div className="flex gap-2">
        <div className="tabular flex h-28 flex-col justify-between text-right text-[10px] leading-none text-muted" aria-hidden>
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>
        <div
          ref={plot}
          role="img"
          aria-label={`Grafik peluang menang Putih, dari ${Math.round(review.wins[0])}% di awal sampai ${Math.round(review.wins[last])}% di akhir. Nilai per langkah tampil saat langkah dipilih.`}
          className="relative h-28 min-w-0 flex-1 cursor-pointer touch-pan-y"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onSelectPly(plyAt(e.clientX));
            setHover(plyAt(e.clientX));
          }}
          onPointerMove={(e) => {
            const p = plyAt(e.clientX);
            setHover(p);
            if (e.buttons > 0 && p !== ply) onSelectPly(p);
          }}
          onPointerUp={(e) => e.pointerType !== "mouse" && setHover(null)}
          onPointerCancel={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {[0, 50, 100].map((y) => (
              <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <polygon points={`0,100 ${points.join(" ")} 100,100`} fill="var(--text)" opacity="0.1" />
            <polyline
              points={points.join(" ")}
              fill="none"
              stroke="var(--text)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <line x1={x(ply)} x2={x(ply)} y1="0" y2="100" stroke="var(--gold)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            {hover !== null && hover !== ply && (
              <line x1={x(hover)} x2={x(hover)} y1="0" y2="100" stroke="var(--muted)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          {marks.map((m) => (
            <span
              key={m.ply}
              aria-hidden
              className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
              style={{ left: `${x(m.ply)}%`, top: `${100 - review.wins[m.ply]}%`, background: MARK_COLOR[m.cls] }}
            />
          ))}
          {tip && (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-1.5 w-max max-w-48 rounded-lg border border-line bg-ink px-2.5 py-1.5 text-xs shadow-lg"
              style={{ left: `${x(tip.ply)}%`, transform: `translateX(-${x(tip.ply)}%)` }}
            >
              <div className="tabular font-semibold">
                {Math.round(tip.win)}% <span className="font-normal text-muted">({formatEval(evals[tip.ply])})</span>
              </div>
              <div className="text-muted">
                {tip.move ? moveLabel(tip.ply, sans[tip.ply - 1]) : "Posisi awal"}
                {tip.move && MOVE_CLASS[tip.move.cls].glyph && ` · ${MOVE_CLASS[tip.move.cls].label}`}
              </div>
            </div>
          )}
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 pl-8 text-[11px] text-muted">
        {(["blunder", "mistake", "inaccuracy"] as const).map((c) => (
          <li key={c} className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ background: MARK_COLOR[c] }} aria-hidden />
            {MOVE_CLASS[c].glyph} {MOVE_CLASS[c].label}
          </li>
        ))}
      </ul>
    </figure>
  );
}
