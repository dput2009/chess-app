"use client";

import { PIECE_GLYPH } from "@/lib/chess/material";

export type PromotionPiece = "q" | "r" | "b" | "n";
const CHOICES: { piece: PromotionPiece; label: string }[] = [
  { piece: "q", label: "Ratu (Menteri)" },
  { piece: "r", label: "Benteng" },
  { piece: "b", label: "Gajah (Peluncur)" },
  { piece: "n", label: "Kuda" },
];

export function PromotionDialog({
  color,
  onSelect,
  onCancel,
}: {
  color: "w" | "b";
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Pilih bidak promosi"
      className="absolute inset-0 z-20 grid place-items-center rounded-md bg-ink/70 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="mb-3 text-center text-sm text-muted">Promosi pion menjadi…</p>
        <div className="grid grid-cols-4 gap-2">
          {CHOICES.map((c) => (
            <button
              key={c.piece}
              type="button"
              title={c.label}
              aria-label={c.label}
              onClick={() => onSelect(c.piece)}
              className="grid size-16 place-items-center rounded-xl border border-line bg-surface-2 text-5xl leading-none transition hover:border-gold hover:bg-ink"
            >
              {PIECE_GLYPH[color][c.piece]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
