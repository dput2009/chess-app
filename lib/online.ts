import { clockState, type ClockInput } from "@/lib/chess/clock";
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
  created_at: string;
  comments_enabled: boolean;
}

export const GAME_COLUMNS =
  "id, created_by, white_id, black_id, status, fen, pgn, ply, base_ms, inc_ms, white_ms, black_ms, last_move_at, started_at, ended_at, result, termination, draw_offer_by, invite_code, league_fixture_id, rematch_of, created_at, comments_enabled";

export interface PlayerInfo {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
}

/** Kontrol waktu liga (tantangan teman: lihat lib/time-control.ts). */
/** Tawaran remis baru boleh mulai langkah ke-30 (aturan Sofia). Server: public.offer_draw. */
export const DRAW_OFFER_MIN_MOVE = 30;
export const DRAW_OFFER_MIN_PLY = (DRAW_OFFER_MIN_MOVE - 1) * 2;

/** Terputus selama ini saat giliran sendiri = kalah otomatis. Server: private.abandon_after(). */
export const ABANDON_MS = 60_000;

export const LEAGUE_TIME_CONTROLS = [
  { key: "3+2", label: "3 + 2", kind: "Blitz", base: 180_000, inc: 2_000 },
  { key: "5+3", label: "5 + 3", kind: "Blitz", base: 300_000, inc: 3_000 },
  { key: "10+5", label: "10 + 5", kind: "Rapid", base: 600_000, inc: 5_000 },
  { key: "15+10", label: "15 + 10", kind: "Rapid", base: 900_000, inc: 10_000 },
  { key: "30+0", label: "30 + 0", kind: "Klasik", base: 1_800_000, inc: 0 },
] as const;

export function timeControlLabel(baseMs: number, incMs: number) {
  return `${Math.round(baseMs / 60_000)}+${Math.round(incMs / 1000)}`;
}

/**
 * Game 'active' yang masih benar-benar dimainkan. Game yang ditinggal kedua pemain tetap 'active'
 * di database sampai ada yang mengklaim waktu habis, jadi jangan ditampilkan sebagai live.
 */
export function isStillLive(g: ClockInput & { started_at: string | null }, nowMs: number): boolean {
  if (g.status !== "active") return false;
  const { running, whiteMs, blackMs } = clockState(g, nowMs);
  if (running) return (running === "w" ? whiteMs : blackMs) > -60_000;
  const since = g.last_move_at ?? g.started_at; // jam belum berjalan (kurang dari 2 langkah)
  return since !== null && nowMs - Date.parse(since) < 15 * 60_000;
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
  CHALLENGE_EXPIRED: "Tautan tantangan ini sudah kedaluwarsa (berlaku 1 jam). Minta tautan baru.",
  REMATCH_NOT_FOR_YOU: "Rematch ini hanya untuk lawan di game sebelumnya.",
  NOT_PLAYER: "Anda bukan pemain di game ini.",
  NOT_ACTIVE: "Game sudah tidak berjalan.",
  CANNOT_ABORT: "Game hanya bisa dibatalkan sebelum kedua pemain melangkah.",
  CANNOT_OFFER_DRAW: "Remis baru bisa ditawarkan mulai langkah ke-30.",
  DRAW_OFFER_TOO_SOON: "Anda baru saja menawarkan remis. Tawaran berikutnya bisa 5 langkah setelah tawaran terakhir.",
  CANNOT_REMATCH: "Rematch tidak tersedia untuk game ini.",
  NOT_YOUR_TURN: "Belum giliran Anda.",
  STALE_STATE: "Posisi sudah berubah. Papan diperbarui.",
  ILLEGAL_MOVE: "Langkah tidak sah.",
  TIME_OUT: "Waktu Anda habis.",
  NOT_EXPIRED: "Waktu lawan belum habis.",
  UNAUTHORIZED: "Sesi login berakhir. Silakan masuk lagi.",
  // Liga
  LEAGUE_NOT_FOUND: "Liga tidak ditemukan.",
  NOT_LEAGUE_MANAGER: "Hanya pengelola liga yang boleh melakukan ini.",
  BAD_SCHEDULE_MODE: "Mode jadwal tidak valid.",
  BAD_SCHEDULE: "Jadwal tidak valid: batas daftar harus di masa depan dan sebelum ronde pertama.",
  TOO_MANY_LEAGUES: "Anda sudah mengelola 2 liga yang belum selesai.",
  REGISTRATION_CLOSED: "Pendaftaran liga sudah ditutup.",
  LEAGUE_FULL: "Peserta liga sudah penuh.",
  LEAGUE_ALREADY_STARTED: "Liga sudah dimulai; perubahan ini tidak bisa dilakukan.",
  NOT_ENOUGH_PLAYERS: "Minimal 2 peserta untuk membuat jadwal.",
  NOT_PAIRED: "Buat jadwal dulu sebelum mempublikasikan liga.",
  START_IN_PAST: "Waktu ronde pertama sudah lewat. Ubah jadwal dulu.",
  FIXTURE_NOT_FOUND: "Pertandingan tidak ditemukan.",
  ROOM_NOT_OPEN: "Room belum dibuka.",
  PLAYER_BUSY: "Jam itu bentrok dengan game lain salah satu pemain.",
  SAME_DAY_PAIR: "Kedua pemain ini sudah bertemu di hari itu. Pertemuan pertama dan kedua harus di hari berbeda.",
  FIRST_NIGHT_OFF: "Malam pertama jatuh di tanggal libur. Ubah jam mulai atau tanggal liburnya.",
  SCHEDULE_CONSTRAINT: "Jadwal tidak bisa disusun dengan ronde per malam ini. Kurangi ronde per malam.",
  FIXTURE_CLOSED: "Pertandingan ini sudah ditutup.",
  LEAGUE_NOT_ACTIVE: "Liga tidak sedang berjalan.",
  FINISH_CURRENT_GAME: "Selesaikan game yang sedang berjalan dulu.",
  PLAYER_NOT_FOUND: "Pemain tidak ditemukan.",
  LEAGUE_NO_ABORT: "Game liga tidak bisa dibatalkan.",
  // Profil & admin
  BAD_DISPLAY_NAME: "Alias harus 2–40 karakter dan tidak boleh berisi @.",
  BAD_USERNAME: "Username 3–20 karakter: huruf kecil, angka, atau garis bawah (_).",
  USERNAME_RESERVED: "Username ini tidak boleh dipakai.",
  USERNAME_TAKEN: "Username sudah dipakai pemain lain.",
  NOT_ADMIN: "Hanya admin yang boleh melakukan ini.",
  CANNOT_CHANGE_SELF: "Admin tidak bisa mengubah status akunnya sendiri.",
  // Komentar
  NOT_GAME_OWNER: "Hanya pembuat game (di liga: pengelola liga) atau admin yang boleh melakukan ini.",
  BAD_COMMENT: "Komentar 1–300 karakter.",
  GAME_NOT_FOUND: "Game tidak ditemukan.",
  COMMENTS_CLOSED: "Komentar dibuka setelah game dimulai.",
  ANALYSIS_NOT_ALLOWED: "Analisis hanya untuk pemain game ini atau anggota liganya.",
  GAME_NOT_FINISHED: "Game belum selesai, jadi belum bisa dianalisis.",
  BAD_ANALYSIS: "Hasil analisis tidak valid dan tidak disimpan.",
  COMMENTS_DISABLED: "Komentar dinonaktifkan untuk game ini.",
  COMMENT_TOO_FAST: "Terlalu cepat. Tunggu sebentar sebelum berkomentar lagi.",
};

/** Ubah kode error RPC/Edge Function menjadi pesan untuk pengguna. */
export function friendlyError(raw: string | null | undefined): string {
  if (!raw) return "Terjadi kesalahan. Coba lagi.";
  // Cocokkan kode utuh dulu (LEAGUE_NOT_ACTIVE ≠ NOT_ACTIVE), lalu kode terpanjang yang terkandung.
  const code =
    raw.match(/[A-Z][A-Z0-9_]{3,}/g)?.find((t) => t in ERRORS) ??
    Object.keys(ERRORS)
      .sort((a, b) => b.length - a.length)
      .find((k) => raw.includes(k));
  return code ? ERRORS[code] : "Terjadi kesalahan. Coba lagi.";
}
