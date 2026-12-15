import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { MatchRoom } from "@/components/league/match-room";
import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/league/server";
import type { PlayerInfo } from "@/lib/online";
import { FIXTURE_COLUMNS, LEAGUE_COLUMNS, type FixtureRow, type LeagueRow } from "@/lib/league/types";

export const metadata: Metadata = { title: "Room liga" };

export default function MatchPage({ params }: PageProps<"/match/[id]">) {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto mt-8 h-96 max-w-xl animate-pulse rounded-2xl bg-surface" />}>
          <MatchLoader params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function MatchLoader({ params }: { params: PageProps<"/match/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) notFound();

  const { data: f0 } = await supabase.from("league_fixtures").select("league_id").eq("id", id).maybeSingle();
  if (!f0) notFound();
  await supabase.rpc("touch_league", { p_league_id: f0.league_id }); // buka room / WO yang jatuh tempo

  const [{ data: fixture }, { data: league }] = await Promise.all([
    supabase.from("league_fixtures").select(FIXTURE_COLUMNS).eq("id", id).single(),
    supabase.from("leagues").select(LEAGUE_COLUMNS).eq("id", f0.league_id).single(),
  ]);
  if (!fixture || !league) notFound();
  const f = fixture as FixtureRow;
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatar_url")
    .in("id", [f.white_id, f.black_id]);
  const players = Object.fromEntries((profiles ?? []).map((p) => [p.id, p as PlayerInfo]));

  return <MatchRoom key={f.id} me={me} initial={f} league={league as LeagueRow} players={players} />;
}
