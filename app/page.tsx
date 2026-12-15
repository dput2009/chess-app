import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActiveGames } from "@/components/active-games";
import { LeagueAlerts } from "@/components/league-alerts";
import { LiveGames } from "@/components/live-games";
import { ProfilePrompt } from "@/components/profile-prompt";

type Mode = {
  href: string;
  title: string;
  desc: string;
  icon: string;
  ready: boolean;
  phase?: string;
};

const MODES: Mode[] = [
  {
    href: "/play/local",
    title: "Satu layar",
    desc: "Dua pemain bergantian di perangkat yang sama. Cocok untuk latihan dan menguji aturan.",
    icon: "♟",
    ready: true,
  },
  {
    href: "/challenge",
    title: "Tantang teman",
    desc: "Buat tautan undangan dengan jam catur Bullet sampai Klasik, atau atur sendiri. Tanpa undo.",
    icon: "♞",
    ready: true,
  },
  {
    href: "/league",
    title: "Liga",
    desc: "Daftar, jadwal diacak otomatis, room dibuka sebelum jam main, klasemen langsung.",
    icon: "♛",
    ready: true,
  },
  {
    href: "/ai",
    title: "Lawan komputer",
    desc: "Stockfish level 1–8, berjalan langsung di browser Anda. Satu-satunya mode dengan ambil kembali.",
    icon: "♜",
    ready: true,
  },
];

export default function LobbyPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <section className="mb-10">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Mau main apa hari ini?</h1>
          <p className="mt-2 max-w-xl text-muted">
            Pilih mode permainan. Mode yang masih berlabel fase sedang dibangun.
          </p>
        </section>

        <Suspense fallback={null}>
          <ProfilePrompt />
        </Suspense>

        <Suspense fallback={null}>
          <LeagueAlerts />
        </Suspense>

        <Suspense fallback={null}>
          <ActiveGames />
        </Suspense>

        <AutoRefresh seconds={30} />
        <Suspense fallback={null}>
          <LiveGames />
        </Suspense>

        <section className="grid gap-4 sm:grid-cols-2">
          {MODES.map((m) =>
            m.ready ? (
              <Link
                key={m.href}
                href={m.href}
                className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-6 transition hover:border-gold/60 hover:bg-surface-2"
              >
                <ModeBody mode={m} />
                <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-gold">
                  Mulai <span className="transition group-hover:translate-x-0.5">→</span>
                </span>
              </Link>
            ) : (
              <div
                key={m.href}
                aria-disabled
                className="relative rounded-2xl border border-dashed border-line bg-surface/50 p-6 opacity-70"
              >
                <ModeBody mode={m} />
                <span className="mt-5 inline-block rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
                  {m.phase} · segera
                </span>
              </div>
            ),
          )}
        </section>
      </main>
    </>
  );
}

function ModeBody({ mode }: { mode: Mode }) {
  return (
    <div className="flex gap-4">
      <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink text-2xl text-gold">{mode.icon}</div>
      <div>
        <h2 className="text-lg font-semibold">{mode.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{mode.desc}</p>
      </div>
    </div>
  );
}
