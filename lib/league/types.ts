/** Tipe baris tabel liga (lihat migrasi 0006). */

export type LeagueStatus = "registration" | "pairing" | "active" | "finished" | "cancelled";
export type ScheduleMode = "dated" | "session";
export type FixtureStatus = "scheduled" | "open" | "playing" | "done" | "forfeit" | "annulled";
export type FixtureResult = "1-0" | "0-1" | "1/2-1/2" | "0-0";

export interface LeagueRow {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  base_ms: number;
  inc_ms: number;
  double_round_robin: boolean;
  status: LeagueStatus;
  schedule_mode: ScheduleMode;
  registration_until: string;
  first_round_at: string;
  round_interval_days: number | null;
  /** Ronde per malam (mode dated). Ronde ke-2 dst. dirangkai per pemain. */
  rounds_per_night: number;
  /** Tanggal tanpa pertandingan (WIB, YYYY-MM-DD). */
  off_dates: string[];
  session_break_min: number;
  open_before_min: number;
  grace_min: number;
  max_players: number;
  published_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export const LEAGUE_COLUMNS =
  "id, name, description, created_by, base_ms, inc_ms, double_round_robin, status, schedule_mode, registration_until, first_round_at, round_interval_days, rounds_per_night, off_dates, session_break_min, open_before_min, grace_min, max_players, published_at, finished_at, created_at";

export interface MemberRow {
  league_id: string;
  player_id: string;
  status: "registered" | "withdrawn";
  joined_at: string;
  withdrawn_at: string | null;
}

export const MEMBER_COLUMNS = "league_id, player_id, status, joined_at, withdrawn_at";

export interface FixtureRow {
  id: string;
  league_id: string;
  round: number;
  board: number;
  white_id: string;
  black_id: string;
  status: FixtureStatus;
  result: FixtureResult | null;
  opens_at: string | null;
  scheduled_at: string | null;
  /** Dirangkai: dibuka paling cepat pada waktu ini, setelah kedua pemain bebas. */
  chain_after: string | null;
  white_checkin_at: string | null;
  black_checkin_at: string | null;
  game_id: string | null;
  finished_at: string | null;
}

export const FIXTURE_COLUMNS =
  "id, league_id, round, board, white_id, black_id, status, result, opens_at, scheduled_at, chain_after, white_checkin_at, black_checkin_at, game_id, finished_at";

export const LEAGUE_STATUS_LABEL: Record<LeagueStatus, string> = {
  registration: "Pendaftaran dibuka",
  pairing: "Menyusun jadwal",
  active: "Berjalan",
  finished: "Selesai",
  cancelled: "Dibatalkan",
};

export const FIXTURE_STATUS_LABEL: Record<FixtureStatus, string> = {
  scheduled: "Terjadwal",
  open: "Room dibuka",
  playing: "Sedang main",
  done: "Selesai",
  forfeit: "WO",
  annulled: "Dibatalkan",
};
