"use client";

import { useEffect, useRef } from "react";

interface Props {
  sans: string[];
  /** Ply yang sedang ditampilkan (0 = posisi awal). */
  viewPly: number;
  onSelectPly: (ply: number) => void;
}

/** Daftar langkah berpasangan (1. e4 e5) dengan sorotan langkah yang sedang dilihat. */
export function MoveList({ sans, viewPly, onSelectPly }: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [viewPly]);

  if (sans.length === 0) {
    return <p className="px-3 py-6 text-center text-sm text-muted">Belum ada langkah.</p>;
  }

  const rows = [];
  for (let i = 0; i < sans.length; i += 2) {
    rows.push({ no: i / 2 + 1, white: { san: sans[i], ply: i + 1 }, black: sans[i + 1] ? { san: sans[i + 1], ply: i + 2 } : null });
  }

  const cell = (m: { san: string; ply: number } | null) =>
    m ? (
      <button
        type="button"
        ref={m.ply === viewPly ? activeRef : undefined}
        onClick={() => onSelectPly(m.ply)}
        className={`rounded px-2 py-1 text-left font-mono text-sm transition ${
          m.ply === viewPly ? "bg-gold/25 text-gold-strong" : "hover:bg-surface-2"
        }`}
      >
        {m.san}
      </button>
    ) : (
      <span />
    );

  return (
    <ol className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-0.5 text-sm">
      {rows.map((r) => (
        <li key={r.no} className="contents">
          <span className="py-1 pl-3 font-mono text-muted tabular">{r.no}.</span>
          {cell(r.white)}
          {cell(r.black)}
        </li>
      ))}
    </ol>
  );
}
