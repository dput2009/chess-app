import type { GameResult, Termination } from "@/lib/chess/status";

/** Baris tabel `games` yang dipakai UI game online (client & server). */
export interface GameRow {
  id: string;
  created_by: string;
  white_id: string | null;
  black_id: string | null;
  status: "waiting" | "active" | "finished" | "aborted";
  fen: string;
  pgn: string;
  ply: number;
  base_ms: number;
  inc_ms: number;
  white_ms: number;
  black_ms: number;
  last_move_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  result: GameResult | null;
  termination: Termination | null;
  draw_offer_by: string | null;
  invite_code: string | null;
  league_fixture_id: string | null;
  rematch_of: string | null;
}

export const GAME_COLUMNS =
  "id, created_by, white_id, black_id, status, fen, pgn, ply, base_ms, inc_ms, white_ms, black_ms, last_move_at, started_at, ended_at, result, termination, draw_offer_by, invite_code, league_fixture_id, rematch_of";

export interface PlayerInfo {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
}

export const TIME_CONTROLS = [
  { key: "3+2", label: "3 + 2", kind: "Blitz", base: 180_000, inc: 2_000 },
  { key: "5+3", label: "5 + 3", kind: "Blitz", base: 300_000, inc: 3_000 },
  { key: "10+5", label: "10 + 5", kind: "Rapid", base: 600_000, inc: 5_000 },
  { key: "15+10", label: "15 + 10", kind: "Rapid", base: 900_000, inc: 10_000 },
  { key: "30+0", label: "30 + 0", kind: "Klasik", base: 1_800_000, inc: 0 },
] as const;

export function timeControlLabel(baseMs: number, incMs: number) {
  return `${Math.round(baseMs / 60_000)}+${Math.round(incMs / 1000)}`;
}

/** Terima baris baru hanya bila tidak lebih lama dari yang sudah ada (event realtime bisa telat). */
export function newerGame(prev: GameRow, next: GameRow): GameRow {
  if (next.id !== prev.id) return prev;
  if (next.ply < prev.ply) return prev;
  if (next.ply === prev.ply && prev.status !== "active" && prev.status !== "waiting" && next.status !== prev.status)
    return prev; // status final tidak boleh mundur
  return next;
}

const ERRORS: Record<string, string> = {
  NOT_MEMBER: "Akun Anda belum terdaftar sebagai pemain.",
  BAD_TIME_CONTROL: "Kontrol waktu tidak valid.",
  BAD_COLOR: "Pilihan warna tidak valid.",
  TOO_MANY_OPEN_CHALLENGES: "Anda punya 5 tantangan yang belum diterima. Batalkan salah satu dulu.",
  CHALLENGE_NOT_FOUND: "Tantangan tidak ditemukan. Periksa tautannya.",
  CHALLENGE_TAKEN: "Tantangan ini sudah diterima orang lain atau sudah dibatalkan.",
  REMATCH_NOT_FOR_YOU: "Rematch ini hanya untuk lawan di game sebelumnya.",
  NOT_PLAYER: "Anda bukan pemain di game ini.",
  NOT_ACTIVE: "Game sudah tidak berjalan.",
  CANNOT_ABORT: "Game hanya bisa dibatalkan sebelum kedua pemain melangkah.",
  CANNOT_OFFER_DRAW: "Remis bisa ditawarkan setelah kedua pemain melangkah.",
  CANNOT_REMATCH: "Rematch tidak tersedia untuk game ini.",
  NOT_YOUR_TURN: "Belum giliran Anda.",
  STALE_STATE: "Posisi sudah berubah. Papan diperbarui.",
  ILLEGAL_MOVE: "Langkah tidak sah.",
  TIME_OUT: "Waktu Anda habis.",
  NOT_EXPIRED: "Waktu lawan belum habis.",
  UNAUTHORIZED: "Sesi login habis. Silakan muat ulang halaman.",
};

/** Ubah kode error RPC/Edge Function menjadi pesan untuk pengguna. */
export function friendlyError(raw: string | null | undefined): string {
  if (!raw) return "Terjadi kesalahan. Coba lagi.";
  const code = Object.keys(ERRORS).find((k) => raw.includes(k));
  return code ? ERRORS[code] : "Terjadi kesalahan. Coba lagi.";
}
