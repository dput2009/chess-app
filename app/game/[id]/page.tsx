import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { OnlineGame, type LeagueInfo } from "@/components/chess/online-game";
import { createClient, getCurrentProfile } from "@/lib/supabase/server";
import { isoFromNow } from "@/lib/league/time";
import { GAME_COLUMNS, type GameRow, type PlayerInfo } from "@/lib/online";

export const metadata: Metadata = { title: "Permainan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function GamePage({ params }: PageProps<"/game/[id]">) {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto mt-6 h-[70vh] max-w-6xl animate-pulse rounded-2xl bg-surface" />}>
          <GameLoader params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function GameLoader({ params }: { params: PageProps<"/game/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) notFound();

  const { data } = await supabase.from("games").select(GAME_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const game = data as GameRow;

  const ids = [game.white_id, game.black_id].filter((x): x is string => Boolean(x));
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", ids)
    : { data: [] };
  const players = Object.fromEntries((profiles ?? []).map((p) => [p.id, p as PlayerInfo]));

  let league: LeagueInfo | null = null;
  let leagueManager: string | null = null;
  if (game.league_fixture_id) {
    const { data: fx } = await supabase
      .from("league_fixtures")
      .select("round, league_id, league:leagues(name, created_by)")
      .eq("id", game.league_fixture_id)
      .maybeSingle();
    if (fx) {
      const l = fx.league as unknown as { name: string; created_by: string } | null;
      league = { id: fx.league_id, name: l?.name ?? "Liga", round: fx.round };
      leagueManager = l?.created_by ?? null;
    }
  }

  // Sama dengan private.can_moderate_game (server tetap memeriksa ulang)
  const profile = await getCurrentProfile();
  const canModerate = me === (game.league_fixture_id ? leagueManager : game.created_by) || profile?.role === "admin";

  // key: komponen di-reset penuh saat berpindah ke game lain (mis. rematch)
  return (
    <OnlineGame
      key={game.id}
      initial={game}
      renderedAt={Date.parse(isoFromNow(0))}
      me={me}
      players={players}
      league={league}
      canModerate={canModerate}
    />
  );
}
