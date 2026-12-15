/**
 * Perhitungan jam catur — dipakai Edge Function (otoritatif) dan client (tampilan).
 * Aturan:
 *  - Jam baru berjalan setelah kedua pemain melangkah sekali (ply >= 2).
 *  - Sisa waktu pihak yang giliran = ms_tersimpan − (sekarang − last_move_at).
 *  - Setelah melangkah, pemain mendapat increment.
 */

export interface ClockInput {
  status: string;
  ply: number;
  white_ms: number;
  black_ms: number;
  inc_ms: number;
  last_move_at: string | null;
}

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  /** Warna yang jamnya sedang berjalan, atau null. */
  running: "w" | "b" | null;
}

export function sideToMove(ply: number): "w" | "b" {
  return ply % 2 === 0 ? "w" : "b";
}

export function clocksRunning(g: Pick<ClockInput, "status" | "ply" | "last_move_at">): boolean {
  return g.status === "active" && g.ply >= 2 && Boolean(g.last_move_at);
}

/** Sisa waktu kedua pemain pada waktu `nowMs` (epoch ms, jam server). */
export function clockState(g: ClockInput, nowMs: number): ClockState {
  if (!clocksRunning(g)) return { whiteMs: g.white_ms, blackMs: g.black_ms, running: null };
  const turn = sideToMove(g.ply);
  const elapsed = Math.max(0, nowMs - Date.parse(g.last_move_at!));
  return {
    whiteMs: turn === "w" ? g.white_ms - elapsed : g.white_ms,
    blackMs: turn === "b" ? g.black_ms - elapsed : g.black_ms,
    running: turn,
  };
}

/** Jam setelah pihak yang giliran melangkah pada `nowMs`. null = waktunya sudah habis. */
export function clockAfterMove(g: ClockInput, nowMs: number): { whiteMs: number; blackMs: number; thinkMs: number } | null {
  const turn = sideToMove(g.ply);
  if (!clocksRunning(g)) {
    return { whiteMs: g.white_ms, blackMs: g.black_ms, thinkMs: 0 };
  }
  const s = clockState(g, nowMs);
  const remaining = turn === "w" ? s.whiteMs : s.blackMs;
  if (remaining <= 0) return null;
  const thinkMs = Math.max(0, nowMs - Date.parse(g.last_move_at!));
  return turn === "w"
    ? { whiteMs: remaining + g.inc_ms, blackMs: g.black_ms, thinkMs }
    : { whiteMs: g.white_ms, blackMs: remaining + g.inc_ms, thinkMs };
}

/** Format tampilan jam: m:ss, dan m:ss.d saat < 10 detik. */
export function formatClock(ms: number): string {
  const t = Math.max(0, ms);
  const totalSec = Math.floor(t / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (t < 10_000) return `${m}:${String(s).padStart(2, "0")}.${Math.floor((t % 1000) / 100)}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
