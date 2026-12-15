import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { listMyGames, type HistoryItem } from "@/lib/history";
import { TERMINATION_LABEL } from "@/lib/chess/status";

export const metadata: Metadata = { title: "Riwayat" };

export default function HistoryPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Riwayat permainan</h1>
        <p className="mt-2 text-muted">Semua game yang tercatat. Pilih untuk memutar ulang langkah demi langkah.</p>
        <Suspense fallback={<ListSkeleton />}>
          <GameList />
        </Suspense>
      </main>
    </>
  );
}

const BADGE: Record<HistoryItem["outcome"], { label: string; cls: string }> = {
  win: { label: "Menang", cls: "bg-ok/15 text-ok border-ok/40" },
  loss: { label: "Kalah", cls: "bg-danger/15 text-danger border-danger/40" },
  draw: { label: "Remis", cls: "bg-muted/15 text-muted border-line" },
  neutral: { label: "Selesai", cls: "bg-gold/10 text-gold border-gold/40" },
  unfinished: { label: "Belum selesai", cls: "bg-surface-2 text-muted border-line" },
};

const MODE_ICON: Record<HistoryItem["mode"], string> = { local: "♟", ai: "♜", online: "♞", league: "♛" };

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

async function GameList() {
  const games = await listMyGames();
  if (games.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
        Belum ada permainan yang tercatat.{" "}
        <Link href="/play/local" className="text-gold hover:underline">
          Mulai main
        </Link>
      </div>
    );
  }
  return (
    <ul className="mt-8 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {games.map((g) => {
        const badge = BADGE[g.outcome];
        return (
          <li key={`${g.kind}-${g.id}`}>
            <Link
              href={`/history/${g.kind}/${g.id}`}
              className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-surface-2"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink text-xl text-gold">
                {MODE_ICON[g.mode]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{g.title}</div>
                <div className="truncate text-xs text-muted">
                  {dateFmt.format(new Date(g.playedAt))}
                  {g.timeControl && ` · ${g.timeControl}`}
                  {` · ${Math.ceil(g.plies / 2)} langkah`}
                  {g.termination && ` · ${TERMINATION_LABEL[g.termination]}`}
                </div>
              </div>
              <span className="hidden font-mono text-sm text-muted sm:inline">{g.result}</span>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${badge.cls}`}>{badge.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-8 space-y-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
      ))}
    </div>
  );
}
