"use client";

import { useEffect, useRef } from "react";
import { MOVE_CLASS, type MoveClass } from "@/lib/analysis/accuracy";
import { MARK_COLOR } from "@/lib/analysis/colors";

interface Props {
  sans: string[];
  /** Ply yang sedang ditampilkan (0 = posisi awal). */
  viewPly: number;
  onSelectPly: (ply: number) => void;
  /** "strip" = satu baris geser horizontal (untuk HP). */
  variant?: "list" | "strip";
  /** Penilaian per langkah dari analisis (indeks 0 = langkah pertama). */
  marks?: MoveClass[];
}

/** Simbol ?? / ? / ?! di belakang langkah yang keliru. */
function Glyph({ cls }: { cls: MoveClass | undefined }) {
  const glyph = cls ? MOVE_CLASS[cls].glyph : "";
  if (!cls || !glyph) return null;
  return (
    <span className="font-semibold" style={{ color: MARK_COLOR[cls] }} title={MOVE_CLASS[cls].label}>
      {glyph}
    </span>
  );
}

/** Daftar langkah berpasangan (1. e4 e5) dengan sorotan langkah yang sedang dilihat. */
export function MoveList({ sans, viewPly, onSelectPly, variant = "list", marks }: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const stripRef = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    const el = activeRef.current;
    if (!el) return;
    if (variant === "strip") {
      // Geser strip saja, jangan menggulir seluruh halaman.
      const strip = stripRef.current;
      if (strip) strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
    } else {
      // Gulir wadah daftar saja (induk <ol>), bukan panel atau halaman di luarnya.
      const box = el.closest("ol")?.parentElement;
      if (!box) return;
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.top < b.top) box.scrollTop -= b.top - r.top + 8;
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 8;
    }
  }, [viewPly, variant, sans.length]);

  if (sans.length === 0) {
    return (
      <p className={`text-center text-sm text-muted ${variant === "strip" ? "px-3 py-2.5" : "px-3 py-6"}`}>
        Belum ada langkah.
      </p>
    );
  }

  if (variant === "strip") {
    return (
      <ol ref={stripRef} className="relative flex items-center gap-0.5 overflow-x-auto px-2 py-1.5 text-sm [scrollbar-width:none]">
        {sans.map((san, i) => {
          const ply = i + 1;
          const active = ply === viewPly;
          return (
            <li key={ply} className="flex shrink-0 items-center">
              {i % 2 === 0 && <span className="pl-1.5 pr-0.5 font-mono text-xs text-muted tabular">{i / 2 + 1}.</span>}
              <button
                type="button"
                ref={active ? activeRef : undefined}
                onClick={() => onSelectPly(ply)}
                className={`min-h-9 rounded-md px-2 font-mono transition ${
                  active ? "bg-gold/25 text-gold-strong" : "active:bg-surface-2"
                }`}
              >
                {san}
                <Glyph cls={marks?.[i]} />
              </button>
            </li>
          );
        })}
      </ol>
    );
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
        <Glyph cls={marks?.[m.ply - 1]} />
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
