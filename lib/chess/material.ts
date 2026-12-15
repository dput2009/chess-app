import type { Chess, PieceSymbol } from "chess.js";

const START: Record<Exclude<PieceSymbol, "k">, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALUE: Record<Exclude<PieceSymbol, "k">, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const ORDER: Exclude<PieceSymbol, "k">[] = ["q", "r", "b", "n", "p"];

export interface MaterialInfo {
  /** Bidak lawan yang sudah dimakan oleh warna ini, urut nilai tertinggi. */
  captured: { w: Exclude<PieceSymbol, "k">[]; b: Exclude<PieceSymbol, "k">[] };
  /** Selisih materi dari sudut pandang putih (positif = putih unggul). */
  diff: number;
}

export function materialInfo(game: Chess): MaterialInfo {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let score = 0;
  for (const row of game.board()) {
    for (const sq of row) {
      if (!sq || sq.type === "k") continue;
      count[sq.color][sq.type] += 1;
      score += (sq.color === "w" ? 1 : -1) * VALUE[sq.type];
    }
  }
  const lost = (color: "w" | "b") =>
    ORDER.flatMap((t) => Array<typeof t>(Math.max(0, START[t] - count[color][t])).fill(t));
  // Putih "memakan" bidak hitam yang hilang, dan sebaliknya.
  return { captured: { w: lost("b"), b: lost("w") }, diff: score };
}

export const PIECE_GLYPH: Record<"w" | "b", Record<Exclude<PieceSymbol, "k">, string>> = {
  w: { q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" },
};
