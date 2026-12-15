import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { LeagueView } from "@/components/league/league-view";
import { loadLeague } from "@/lib/league/server";

export const metadata: Metadata = { title: "Liga" };

export default function LeaguePage({ params }: PageProps<"/league/[id]">) {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto mt-8 h-[60vh] max-w-5xl animate-pulse rounded-2xl bg-surface" />}>
          <LeagueLoader params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function LeagueLoader({ params }: { params: PageProps<"/league/[id]">["params"] }) {
  const { id } = await params;
  const bundle = await loadLeague(id);
  if (!bundle) notFound();
  return (
    <LeagueView
      key={bundle.league.id}
      me={bundle.me}
      isAdmin={bundle.isAdmin}
      initialLeague={bundle.league}
      initialMembers={bundle.members}
      initialFixtures={bundle.fixtures}
      initialPlayers={bundle.players}
    />
  );
}
