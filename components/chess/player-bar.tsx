import type { ReactNode } from "react";
import { PIECE_GLYPH } from "@/lib/chess/material";
import type { PieceSymbol } from "chess.js";

interface Props {
  name: string;
  subtitle?: string;
  color: "w" | "b";
  captured: Exclude<PieceSymbol, "k">[];
  /** Keunggulan materi pemain ini (>0 ditampilkan). */
  advantage: number;
  active: boolean;
  /** Penanda di antara identitas dan jam (mis. hitung mundur terputus). */
  notice?: ReactNode;
  clock?: ReactNode;
}

/** Kartu pemain di atas/bawah papan: identitas, bidak yang dimakan, selisih materi, jam. */
export function PlayerBar({ name, subtitle, color, captured, advantage, active, notice, clock }: Props) {
  const opponent = color === "w" ? "b" : "w";
  return (
    <div className="flex items-center gap-3 py-2">
      <div
        className={`grid size-9 shrink-0 place-items-center rounded-lg border text-xl ${
          color === "w" ? "border-line bg-[#ebe7e0] text-[#0f1115]" : "border-line bg-[#0f1115] text-[#ebe7e0]"
        }`}
        aria-hidden
      >
        {color === "w" ? "♔" : "♚"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{name}</span>
          {active && <span className="size-2 shrink-0 rounded-full bg-ok" title="Giliran jalan" />}
          {/* Saat ada penanda, @username disembunyikan di HP supaya nama tidak terpotong. */}
          {subtitle && <span className={`truncate text-xs text-muted ${notice ? "hidden sm:inline" : ""}`}>{subtitle}</span>}
        </div>
        <div className="flex h-5 items-center text-base leading-none text-muted" aria-label="Bidak yang dimakan">
          <span className="tracking-[-0.2em]">{captured.map((p) => PIECE_GLYPH[opponent][p]).join("")}</span>
          {advantage > 0 && <span className="ml-2 text-xs font-medium text-text">+{advantage}</span>}
        </div>
      </div>
      {notice}
      {clock}
    </div>
  );
}
