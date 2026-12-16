import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { GameReplay } from "@/components/chess/game-replay";
import { getMyActiveGameId } from "@/lib/active-game";
import { getOfflineReplay, getOnlineReplay, getSavedAnalysis } from "@/lib/history";

export const metadata: Metadata = { title: "Putar ulang" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default function ReplayPage({ params }: PageProps<"/history/[kind]/[id]">) {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto mt-10 h-[60vh] max-w-6xl animate-pulse rounded-2xl bg-surface" />}>
          <Replay params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Replay({ params }: { params: PageProps<"/history/[kind]/[id]">["params"] }) {
  const { kind, id } = await params;
  if (!UUID.test(id) || (kind !== "offline" && kind !== "online")) notFound();

  const [data, analysis, activeGameId] = await Promise.all([
    kind === "offline" ? getOfflineReplay(id) : getOnlineReplay(id),
    getSavedAnalysis(kind, id),
    getMyActiveGameId(),
  ]);
  if (!data) notFound();

  return (
    <GameReplay
      title={data.title}
      subtitle={dateFmt.format(new Date(data.playedAt))}
      pgn={data.pgn}
      whiteName={data.whiteName}
      blackName={data.blackName}
      result={data.result}
      termination={data.termination}
      orientation={data.orientation}
      backHref={data.mine ? "/history" : "/history?tampil=semua"}
      analysis={
        data.finished && analysis.allowed
          ? { kind, id, saved: analysis.evals, analyzedBy: analysis.analyzedBy, canReplace: analysis.canReplace, activeGameId }
          : null
      }
    />
  );
}
