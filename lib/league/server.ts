import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PlayerInfo } from "@/lib/online";
import {
  FIXTURE_COLUMNS,
  LEAGUE_COLUMNS,
  MEMBER_COLUMNS,
  type FixtureRow,
  type LeagueRow,
  type MemberRow,
} from "./types";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LeagueBundle {
  me: string;
  isAdmin: boolean;
  league: LeagueRow;
  members: MemberRow[];
  fixtures: FixtureRow[];
  players: Record<string, PlayerInfo>;
}

/** Semua data satu liga untuk halaman/route (RLS: hanya anggota terdaftar yang bisa membaca). */
export async function loadLeague(id: string): Promise<LeagueBundle | null> {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  // Proses yang sudah jatuh tempo (buka room, WO) sebelum dibaca — cadangan bila cron terlambat
  await supabase.rpc("touch_league", { p_league_id: id });

  const [{ data: league }, { data: members }, { data: fixtures }] = await Promise.all([
    supabase.from("leagues").select(LEAGUE_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("league_members").select(MEMBER_COLUMNS).eq("league_id", id).order("joined_at"),
    supabase.from("league_fixtures").select(FIXTURE_COLUMNS).eq("league_id", id).order("round").order("board"),
  ]);
  if (!league) return null;

  const ids = new Set<string>([(league as LeagueRow).created_by, me]);
  for (const m of members ?? []) ids.add(m.player_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatar_url, role")
    .in("id", [...ids]);

  return {
    me,
    isAdmin: (profiles ?? []).some((p) => p.id === me && p.role === "admin"),
    league: league as LeagueRow,
    members: (members ?? []) as MemberRow[],
    fixtures: (fixtures ?? []) as FixtureRow[],
    players: Object.fromEntries((profiles ?? []).map((p) => [p.id, p as PlayerInfo])),
  };
}
