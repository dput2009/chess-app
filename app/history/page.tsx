import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { SHARED_HISTORY_DAYS, listMyGames, listRecentGames, type HistoryItem } from "@/lib/history";
import { TERMINATION_LABEL } from "@/lib/chess/status";

export const metadata: Metadata = { title: "Riwayat" };

export default function HistoryPage({ searchParams }: PageProps<"/history">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Riwayat permainan</h1>
        <Suspense fallback={<ListSkeleton />}>
          <GameList searchParams={searchParams} />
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

async function GameList({ searchParams }: { searchParams: PageProps<"/history">["searchParams"] }) {
  const all = (await searchParams).tampil === "semua";
  const games = all ? await listRecentGames() : await listMyGames();
  return (
    <>
      <nav aria-label="Pilih riwayat" className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 text-center text-sm sm:inline-grid">
        {[
          { href: "/history", label: "Game saya", active: !all },
          { href: "/history?tampil=semua", label: "Semua pemain", active: all },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.active ? "page" : undefined}
            className={`rounded-lg px-4 py-2.5 font-medium transition sm:py-1.5 ${
              t.active ? "bg-gold text-on-accent" : "text-muted hover:bg-surface-2 hover:text-text"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-sm text-muted">
        {all
          ? `Game online dan liga semua pemain yang selesai dalam ${SHARED_HISTORY_DAYS} hari terakhir. Pilih untuk memutar ulang.`
          : `Semua game Anda, tanpa batas waktu. Game online Anda juga terlihat pemain lain selama ${SHARED_HISTORY_DAYS} hari.`}
      </p>
      {games.length === 0 ? <Empty all={all} /> : <Games games={games} />}
    </>
  );
}

function Empty({ all }: { all: boolean }) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
      {all ? `Belum ada game yang selesai dalam ${SHARED_HISTORY_DAYS} hari terakhir.` : "Belum ada permainan yang tercatat."}{" "}
      <Link href={all ? "/challenge" : "/play/local"} className="text-gold hover:underline">
        {all ? "Tantang teman" : "Mulai main"}
      </Link>
    </div>
  );
}

/** Nama kedua pemain, satu baris masing-masing supaya tidak terpotong di HP; pemenang ditandai. */
function Players({ players, result }: { players: { white: string; black: string }; result: HistoryItem["result"] }) {
  const row = (icon: string, name: string, won: boolean) => (
    <div className={`truncate ${won ? "font-semibold" : "text-muted"}`}>
      <span aria-hidden>{icon}</span> {name}
      {won && <span className="sr-only"> (menang)</span>}
    </div>
  );
  return (
    <>
      {row("♔", players.white, result === "1-0")}
      {row("♚", players.black, result === "0-1")}
    </>
  );
}

function Games({ games }: { games: HistoryItem[] }) {
  return (
    <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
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
                {g.players ? (
                  <Players players={g.players} result={g.result} />
                ) : (
                  <div className="truncate font-medium">{g.title}</div>
                )}
                <div className="text-xs text-muted sm:truncate">
                  {dateFmt.format(new Date(g.playedAt))}
                  {g.timeControl && ` · ${g.timeControl}`}
                  {` · ${Math.ceil(g.plies / 2)} langkah`}
                  {g.termination && ` · ${TERMINATION_LABEL[g.termination]}`}
                </div>
              </div>
              {!g.players && <span className="hidden font-mono text-sm text-muted sm:inline">{g.result}</span>}
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${badge.cls}`}>
                {g.players ? (g.result === "1/2-1/2" ? "Remis" : g.result) : badge.label}
              </span>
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
