import type { Chess } from "chess.js";

/**
 * Logika status permainan yang dipakai bersama oleh client (Next.js)
 * dan nanti oleh Edge Function (Deno). Jangan impor apa pun selain tipe chess.js.
 */

export type GameResult = "1-0" | "0-1" | "1/2-1/2";

export type Termination =
  | "checkmate"
  | "stalemate"
  | "threefold"
  | "fifty_moves"
  | "insufficient_material"
  | "resign"
  | "timeout"
  | "agreement"
  | "abort"
  | "forfeit"
  | "expired"
  | "abandoned";

export interface GameOutcome {
  result: GameResult;
  termination: Termination;
}

/** Hasil otomatis dari posisi papan (bukan resign/waktu/kesepakatan). */
export function boardOutcome(game: Chess): GameOutcome | null {
  if (game.isCheckmate()) {
    // Pihak yang giliran jalan adalah pihak yang kena skakmat.
    return { result: game.turn() === "w" ? "0-1" : "1-0", termination: "checkmate" };
  }
  if (game.isStalemate()) return { result: "1/2-1/2", termination: "stalemate" };
  if (game.isInsufficientMaterial()) return { result: "1/2-1/2", termination: "insufficient_material" };
  if (game.isThreefoldRepetition()) return { result: "1/2-1/2", termination: "threefold" };
  if (game.isDrawByFiftyMoves()) return { result: "1/2-1/2", termination: "fifty_moves" };
  return null;
}

/**
 * Hasil saat waktu habis (aturan FIDE 6.9): pihak yang waktunya habis kalah,
 * KECUALI lawan tidak punya materi yang mungkin untuk menskakmat → remis.
 */
export function timeoutOutcome(game: Chess, flaggedColor: "w" | "b"): GameOutcome {
  const winner = flaggedColor === "w" ? "b" : "w";
  if (!canPossiblyMate(game, winner)) return { result: "1/2-1/2", termination: "timeout" };
  return { result: winner === "w" ? "1-0" : "0-1", termination: "timeout" };
}

/** Pendekatan umum: hanya raja, atau raja + satu bidak minor → tidak bisa menskakmat. */
export function canPossiblyMate(game: Chess, color: "w" | "b"): boolean {
  let minors = 0;
  for (const row of game.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== color || sq.type === "k") continue;
      if (sq.type === "p" || sq.type === "q" || sq.type === "r") return true;
      minors += 1;
    }
  }
  return minors >= 2;
}

export const TERMINATION_LABEL: Record<Termination, string> = {
  checkmate: "Skakmat",
  stalemate: "Remis — stalemate (pat)",
  threefold: "Remis — posisi berulang 3 kali",
  fifty_moves: "Remis — aturan 50 langkah",
  insufficient_material: "Remis — materi tidak cukup",
  resign: "Menyerah",
  timeout: "Waktu habis",
  agreement: "Remis — kesepakatan",
  abort: "Dibatalkan",
  forfeit: "Walkover",
  expired: "Kedaluwarsa",
  abandoned: "Lawan terputus lebih dari 1 menit",
};

export function describeOutcome(o: GameOutcome): string {
  const who =
    o.result === "1-0" ? "Putih menang" : o.result === "0-1" ? "Hitam menang" : "Remis";
  if (o.result === "1/2-1/2") return TERMINATION_LABEL[o.termination];
  return `${who} — ${TERMINATION_LABEL[o.termination]}`;
}

/** Konversi langkah UCI (e7e8q) ke objek untuk chess.js. */
export function parseUci(uci: string): { from: string; to: string; promotion?: string } | null {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!m) return null;
  return { from: m[1], to: m[2], ...(m[3] ? { promotion: m[3] } : {}) };
}
