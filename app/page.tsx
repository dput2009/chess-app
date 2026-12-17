import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActiveGames } from "@/components/active-games";
import { LeagueAlerts } from "@/components/league-alerts";
import { LiveGames } from "@/components/live-games";
import { ProfilePrompt } from "@/components/profile-prompt";
import { PushPrompt } from "@/components/push-prompt";
import { PageHero, SectionTitle, StatTile } from "@/components/ui/page-hero";
import { getCurrentProfile } from "@/lib/supabase/server";
import { listMyGames } from "@/lib/history";

type Mode = {
  href: string;
  title: string;
  desc: string;
  icon: string;
  tags: string[];
};

const MODES: Mode[] = [
  {
    href: "/challenge",
    title: "Tantang teman",
    desc: "Buat tautan undangan dengan jam catur Bullet sampai Klasik, atau atur sendiri.",
    icon: "♞",
    tags: ["Online", "Tanpa undo"],
  },
  {
    href: "/league",
    title: "Liga",
    desc: "Daftar, jadwal diacak otomatis, room dibuka sebelum jam main, klasemen langsung.",
    icon: "♛",
    tags: ["Round-robin", "Klasemen"],
  },
  {
    href: "/ai",
    title: "Lawan komputer",
    desc: "Stockfish berjalan langsung di browser Anda. Satu-satunya mode dengan ambil kembali.",
    icon: "♜",
    tags: ["Level 1–8", "Bisa undo"],
  },
  {
    href: "/play/local",
    title: "Satu layar",
    desc: "Dua pemain bergantian di perangkat yang sama. Cocok untuk latihan dan menguji aturan.",
    icon: "♟",
    tags: ["Offline", "Latihan"],
  },
];

export default function LobbyPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">
        <Suspense fallback={<div className="mb-8 h-56 animate-pulse rounded-3xl bg-surface" />}>
          <Hero />
        </Suspense>

        <Suspense fallback={null}>
          <ProfilePrompt />
        </Suspense>
        <PushPrompt className="mb-6" />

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

        <SectionTitle>Mulai main</SectionTitle>
        <section className="grid gap-4 sm:grid-cols-2">
          {MODES.map((m, i) => (
            <Link
              key={m.href}
              href={m.href}
              className={`group relative overflow-hidden rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-xl hover:shadow-black/30 ${
                i === 0 ? "bg-gradient-to-br from-gold/[0.10] to-surface" : ""
              }`}
            >
              <span aria-hidden className="pointer-events-none absolute -bottom-8 -right-2 select-none font-display text-[140px] leading-none text-text/[0.05] transition group-hover:text-gold/[0.10]">
                {m.icon}
              </span>
              <div className="relative flex gap-4">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl border border-gold/20 bg-gradient-to-br from-ink to-surface-2 text-3xl text-gold shadow-inner">
                  {m.icon}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-semibold">{m.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{m.desc}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.tags.map((t) => (
                      <span key={t} className="rounded-full border border-line bg-ink/40 px-2 py-0.5 text-[11px] text-text/80">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <span className="relative mt-5 inline-flex items-center gap-1 text-sm font-semibold text-gold">
                Mulai <span className="transition group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </section>
      </main>
    </>
  );
}

async function Hero() {
  const [profile, games] = await Promise.all([getCurrentProfile(), listMyGames(200)]);
  const first = profile?.display_name.split(/\s+/)[0] ?? "Pemain";
  const rated = games.filter((g) => g.outcome === "win" || g.outcome === "loss" || g.outcome === "draw");
  const w = rated.filter((g) => g.outcome === "win").length;
  const d = rated.filter((g) => g.outcome === "draw").length;
  const l = rated.filter((g) => g.outcome === "loss").length;
  const streak = (() => {
    let n = 0;
    for (const g of rated) {
      if (g.outcome !== "win") break;
      n++;
    }
    return n;
  })();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", timeZone: "Asia/Jakarta" }).format(new Date()));
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";

  return (
    <PageHero
      eyebrow={greet}
      title={
        <>
          Halo, {first}! <span className="text-gold">Mau main apa hari ini?</span>
        </>
      }
      subtitle="Tantang teman, ikut liga, atau asah taktik lawan Stockfish."
      icon="♔"
      action={
        <Link href="/challenge" className="rounded-xl bg-gold px-5 py-3 font-semibold text-on-accent shadow-lg shadow-gold/20 transition hover:bg-gold-strong">
          ♞ Tantang teman
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Total game" value={games.length} sub={<Link href="/history" className="hover:text-gold">Lihat riwayat →</Link>} />
        <StatTile label="Menang" value={w} tone="ok" sub={rated.length ? `${Math.round((w / rated.length) * 100)}% win rate` : "—"} />
        <StatTile label="Remis · Kalah" value={`${d} · ${l}`} />
        <StatTile label="Seri menang" value={streak ? `🔥 ${streak}` : "0"} tone="gold" sub="berturut-turut" />
      </div>
    </PageHero>
  );
}
