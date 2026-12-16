import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PackedEval } from "@/lib/analysis/accuracy";
import type { GameResult, Termination } from "@/lib/chess/status";
import { isoFromNow } from "@/lib/league/time";

/** Batas riwayat game pemain lain. Ditegakkan juga oleh policy "anggota lihat game" di database. */
export const SHARED_HISTORY_DAYS = 7;

export type HistoryKind = "offline" | "online";

export interface HistoryItem {
  kind: HistoryKind;
  id: string;
  mode: "local" | "ai" | "online" | "league";
  title: string;
  /** Diisi di riwayat bersama: nama kedua pemain. */
  players?: { white: string; black: string };
  /** Hasil dari sudut pandang saya bila relevan. */
  outcome: "win" | "loss" | "draw" | "neutral" | "unfinished";
  result: GameResult | "*";
  termination: Termination | null;
  plies: number;
  timeControl: string | null;
  playedAt: string;
}

type OfflineRow = {
  id: string;
  mode: "local" | "ai";
  level: number | null;
  player_color: "white" | "black" | null;
  result: GameResult | "*";
  termination: Termination | null;
  ply_count: number;
  created_at: string;
};

type OnlineRow = {
  id: string;
  white_id: string | null;
  black_id: string | null;
  result: GameResult | null;
  termination: Termination | null;
  ply: number;
  base_ms: number;
  inc_ms: number;
  ended_at: string | null;
  created_at: string;
  league_fixture_id: string | null;
  white: { display_name: string } | null;
  black: { display_name: string } | null;
};

function perspective(result: GameResult | "*" | null, myColor: "white" | "black" | null): HistoryItem["outcome"] {
  if (!result || result === "*") return "unfinished";
  if (!myColor) return "neutral";
  if (result === "1/2-1/2") return "draw";
  const whiteWon = result === "1-0";
  return (myColor === "white") === whiteWon ? "win" : "loss";
}

export function formatTimeControl(baseMs: number, incMs: number) {
  return `${Math.round(baseMs / 60000)}+${Math.round(incMs / 1000)}`;
}

/** Semua game milik pengguna yang login (offline + online selesai), terbaru dulu. */
export async function listMyGames(limit = 100): Promise<HistoryItem[]> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return [];

  const [offline, online] = await Promise.all([
    supabase
      .from("offline_games")
      .select("id, mode, level, player_color, result, termination, ply_count, created_at")
      .eq("player_id", me)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("games")
      .select(
        "id, white_id, black_id, result, termination, ply, base_ms, inc_ms, ended_at, created_at, league_fixture_id, white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name)",
      )
      .or(`white_id.eq.${me},black_id.eq.${me}`)
      .in("status", ["finished", "aborted"])
      .order("ended_at", { ascending: false })
      .limit(limit),
  ]);

  const items: HistoryItem[] = [];

  for (const g of (offline.data ?? []) as OfflineRow[]) {
    items.push({
      kind: "offline",
      id: g.id,
      mode: g.mode,
      title: g.mode === "ai" ? `Lawan komputer · level ${g.level}` : "Satu layar",
      outcome: g.mode === "ai" ? perspective(g.result, g.player_color) : g.result === "*" ? "unfinished" : "neutral",
      result: g.result,
      termination: g.termination,
      plies: g.ply_count,
      timeControl: null,
      playedAt: g.created_at,
    });
  }

  for (const g of (online.data ?? []) as unknown as OnlineRow[]) {
    const myColor = g.white_id === me ? "white" : "black";
    const opponent = myColor === "white" ? g.black?.display_name : g.white?.display_name;
    items.push({
      kind: "online",
      id: g.id,
      mode: g.league_fixture_id ? "league" : "online",
      title: `vs ${opponent ?? "lawan"}`,
      outcome: perspective(g.result, myColor),
      result: g.result ?? "*",
      termination: g.termination,
      plies: g.ply,
      timeControl: formatTimeControl(g.base_ms, g.inc_ms),
      playedAt: g.ended_at ?? g.created_at,
    });
  }

  return items.sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, limit);
}

/** Game online semua anggota yang selesai dalam 7 hari terakhir, terbaru dulu. */
export async function listRecentGames(limit = 100): Promise<HistoryItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("games")
    .select(
      "id, result, termination, ply, base_ms, inc_ms, ended_at, created_at, league_fixture_id, white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name)",
    )
    .eq("status", "finished")
    .gte("ended_at", isoFromNow(-24 * SHARED_HISTORY_DAYS))
    .order("ended_at", { ascending: false })
    .limit(limit);

  return ((data ?? []) as unknown as OnlineRow[]).map((g) => {
    const players = { white: g.white?.display_name ?? "Putih", black: g.black?.display_name ?? "Hitam" };
    return {
      kind: "online",
      id: g.id,
      mode: g.league_fixture_id ? "league" : "online",
      title: `${players.white} vs ${players.black}`,
      players,
      outcome: "neutral",
      result: g.result ?? "*",
      termination: g.termination,
      plies: g.ply,
      timeControl: formatTimeControl(g.base_ms, g.inc_ms),
      playedAt: g.ended_at ?? g.created_at,
    };
  });
}

export interface ReplayData {
  title: string;
  pgn: string;
  whiteName: string;
  blackName: string;
  result: GameResult | "*";
  termination: Termination | null;
  playedAt: string;
  orientation: "white" | "black";
  /** Saya salah satu pemainnya (atau pemilik game offline). */
  mine: boolean;
  /** Game sudah selesai: hanya game selesai yang boleh dianalisis engine. */
  finished: boolean;
}

export interface SavedAnalysis {
  /** Saya boleh melihat/membuat analisis game ini (pemainnya, anggota liganya, admin, atau pemilik game offline). */
  allowed: boolean;
  canReplace: boolean;
  evals: PackedEval[] | null;
  analyzedBy: string | null;
}

/** Analisis engine tersimpan. Hak akses diputuskan database. */
export async function getSavedAnalysis(kind: HistoryKind, id: string): Promise<SavedAnalysis> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_game_analysis", { p_kind: kind, p_id: id });
  const a = data as { allowed: boolean; can_replace?: boolean; evals?: PackedEval[] | null; analyzed_by?: string | null } | null;
  return {
    allowed: a?.allowed ?? false,
    canReplace: a?.can_replace ?? false,
    evals: a?.evals ?? null,
    analyzedBy: a?.analyzed_by ?? null,
  };
}

/** Data replay game online (anggota boleh membaca semua game — RLS). */
export async function getOnlineReplay(id: string): Promise<ReplayData | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  const { data } = await supabase
    .from("games")
    .select(
      "status, white_id, black_id, pgn, result, termination, base_ms, inc_ms, ended_at, created_at, league_fixture_id, white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const g = data as unknown as OnlineRow & { pgn: string; status: string };
  const white = g.white?.display_name ?? "Putih";
  const black = g.black?.display_name ?? "Hitam";
  return {
    title: `${g.league_fixture_id ? "Liga" : "Online"} · ${white} vs ${black} · ${formatTimeControl(g.base_ms, g.inc_ms)}`,
    pgn: g.pgn,
    whiteName: white,
    blackName: black,
    result: g.result ?? "*",
    termination: g.termination,
    playedAt: g.ended_at ?? g.created_at,
    orientation: g.black_id === me ? "black" : "white",
    mine: me !== undefined && (g.white_id === me || g.black_id === me),
    finished: g.status === "finished",
  };
}

/** Data replay game offline milik saya (RLS memastikan hanya pemiliknya). */
export async function getOfflineReplay(id: string): Promise<ReplayData | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("offline_games")
    .select("mode, level, player_color, pgn, result, termination, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const g = data as OfflineRow & { pgn: string };
  const ai = g.mode === "ai";
  return {
    title: ai ? `Lawan komputer · level ${g.level}` : "Satu layar",
    pgn: g.pgn,
    whiteName: ai ? (g.player_color === "white" ? "Anda" : `Komputer (lv ${g.level})`) : "Putih",
    blackName: ai ? (g.player_color === "black" ? "Anda" : `Komputer (lv ${g.level})`) : "Hitam",
    result: g.result,
    termination: g.termination,
    playedAt: g.created_at,
    orientation: g.player_color ?? "white",
    mine: true,
    finished: true,
  };
}
