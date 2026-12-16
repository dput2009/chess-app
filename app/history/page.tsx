import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { Avatar } from "@/components/league/league-ui";
import { PageHero, StatTile } from "@/components/ui/page-hero";
import { SHARED_HISTORY_DAYS, listMyGames, listRecentGames, type HistoryItem } from "@/lib/history";
import { TERMINATION_LABEL } from "@/lib/chess/status";
import { isoFromNow } from "@/lib/league/time";

export const metadata: Metadata = { title: "Riwayat" };

export default function HistoryPage({ searchParams }: PageProps<"/history">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:py-10">
        <Suspense fallback={<ListSkeleton />}>
          <GameList searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

const OUTCOME: Record<HistoryItem["outcome"], { label: string; pill: string; bar: string }> = {
  win: { label: "Menang", pill: "bg-ok/15 text-ok", bar: "bg-ok" },
  loss: { label: "Kalah", pill: "bg-danger/15 text-danger", bar: "bg-danger" },
  draw: { label: "Remis", pill: "bg-muted/15 text-text/80", bar: "bg-muted" },
  neutral: { label: "Selesai", pill: "bg-gold/10 text-gold", bar: "bg-gold/60" },
  unfinished: { label: "Belum selesai", pill: "bg-surface-2 text-muted", bar: "bg-line" },
};

const MODES: { key: HistoryItem["mode"] | "all"; label: string; icon: string }[] = [
  { key: "all", label: "Semua", icon: "◎" },
  { key: "online", label: "Online", icon: "♞" },
  { key: "league", label: "Liga", icon: "♛" },
  { key: "ai", label: "Komputer", icon: "♜" },
  { key: "local", label: "Satu layar", icon: "♟" },
];
const MODE_ICON: Record<HistoryItem["mode"], string> = { local: "♟", ai: "♜", online: "♞", league: "♛" };
const MODE_LABEL: Record<HistoryItem["mode"], string> = { local: "Satu layar", ai: "Komputer", online: "Online", league: "Liga" };

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });
const dayLabelFmt = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const timeFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

function dayLabel(iso: string, today: string, yesterday: string) {
  const k = dayKey.format(new Date(iso));
  if (k === today) return "Hari ini";
  if (k === yesterday) return "Kemarin";
  return dayLabelFmt.format(new Date(iso));
}

async function GameList({ searchParams }: { searchParams: PageProps<"/history">["searchParams"] }) {
  const sp = await searchParams;
  const all = sp.tampil === "semua";
  const mode = (typeof sp.mode === "string" ? sp.mode : "all") as HistoryItem["mode"] | "all";
  const games = all ? await listRecentGames() : await listMyGames();
  const filtered = mode === "all" ? games : games.filter((g) => g.mode === mode);

  const rated = games.filter((g) => ["win", "loss", "draw"].includes(g.outcome));
  const w = rated.filter((g) => g.outcome === "win").length;
  const d = rated.filter((g) => g.outcome === "draw").length;
  const l = rated.filter((g) => g.outcome === "loss").length;

  const now = Date.parse(isoFromNow(0));
  const today = dayKey.format(new Date(now));
  const yesterday = dayKey.format(new Date(now - 86_400_000));
  const groups = new Map<string, HistoryItem[]>();
  for (const g of filtered) {
    const label = dayLabel(g.playedAt, today, yesterday);
    groups.set(label, [...(groups.get(label) ?? []), g]);
  }
  const href = (p: { tampil?: string; mode?: string }) => {
    const q = new URLSearchParams();
    const t = p.tampil ?? (all ? "semua" : undefined);
    const m = p.mode ?? (mode === "all" ? undefined : mode);
    if (t) q.set("tampil", t);
    if (m && m !== "all") q.set("mode", m);
    const s = q.toString();
    return s ? `/history?${s}` : "/history";
  };
  const counts = (k: (typeof MODES)[number]["key"]) => (k === "all" ? games.length : games.filter((g) => g.mode === k).length);

  return (
    <>
      <PageHero
        eyebrow="Arsip permainan"
        title="Riwayat permainan"
        subtitle={
          all
            ? `Game online dan liga semua pemain yang selesai dalam ${SHARED_HISTORY_DAYS} hari terakhir. Pilih untuk memutar ulang.`
            : `Semua game Anda, tanpa batas waktu. Game online Anda juga terlihat pemain lain selama ${SHARED_HISTORY_DAYS} hari.`
        }
        icon="♚"
        action={
          <nav aria-label="Pilih riwayat" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink/50 p-1 text-center text-sm backdrop-blur">
            {[
              { href: href({ tampil: "", mode: "all" }).replace(/\?$/, ""), label: "Game saya", active: !all },
              { href: href({ tampil: "semua", mode: "all" }), label: "Semua pemain", active: all },
            ].map((t) => (
              <Link
                key={t.label}
                href={t.href}
                aria-current={t.active ? "page" : undefined}
                className={`rounded-lg px-4 py-2 font-medium transition ${t.active ? "bg-gold text-on-accent" : "text-muted hover:bg-surface-2 hover:text-text"}`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        }
      >
        {!all && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Total game" value={games.length} />
            <StatTile label="Menang" value={w} tone="ok" />
            <StatTile label="Remis" value={d} />
            <StatTile label="Kalah" value={l} tone="danger" />
            {rated.length > 0 && (
              <div className="col-span-2 sm:col-span-4">
                <div className="mb-1.5 flex justify-between text-xs text-muted">
                  <span>Win rate {Math.round((w / rated.length) * 100)}%</span>
                  <span>{rated.length} game berhasil dihitung</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-ink/60">
                  <span className="bg-ok" style={{ width: `${(w / rated.length) * 100}%` }} />
                  <span className="bg-muted/60" style={{ width: `${(d / rated.length) * 100}%` }} />
                  <span className="bg-danger" style={{ width: `${(l / rated.length) * 100}%` }} />
                </div>
              </div>
            )}
          </div>
        )}
      </PageHero>

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {MODES.filter((m) => m.key === "all" || counts(m.key) > 0).map((m) => {
          const active = mode === m.key;
          return (
            <Link
              key={m.key}
              href={href({ mode: m.key })}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition ${
                active ? "border-gold bg-gold/15 text-gold" : "border-line bg-surface text-muted hover:border-muted hover:text-text"
              }`}
            >
              <span aria-hidden>{m.icon}</span>
              {m.label}
              <span className={`rounded-full px-1.5 text-[11px] ${active ? "bg-gold/25" : "bg-surface-2"}`}>{counts(m.key)}</span>
            </Link>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Empty all={all} />
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([label, items]) => (
            <section key={label}>
              <h2 className="mb-2 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted">
                {label}
                <span className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
                <span className="normal-case tracking-normal">{items.length} game</span>
              </h2>
              <ul className="space-y-2">
                {items.map((g) => (
                  <GameRow key={`${g.kind}-${g.id}`} g={g} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function GameRow({ g }: { g: HistoryItem }) {
  const o = OUTCOME[g.outcome];
  const opponent = g.title.startsWith("vs ") ? g.title.slice(3) : null;
  return (
    <li>
      <Link
        href={`/history/${g.kind}/${g.id}`}
        className="group relative flex items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface py-3 pl-4 pr-3 transition hover:border-gold/50 hover:bg-surface-2 sm:gap-4"
      >
        <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${g.players ? "bg-gold/50" : o.bar}`} />
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-gold/15 bg-gradient-to-br from-ink to-surface-2 text-xl text-gold" title={MODE_LABEL[g.mode]}>
          {MODE_ICON[g.mode]}
        </span>

        <div className="min-w-0 flex-1">
          {g.players ? (
            <div className="space-y-0.5 text-sm">
              <div className={`flex items-center gap-2 truncate ${g.result === "1-0" ? "font-semibold" : "text-text/80"}`}>
                <span className="size-2.5 shrink-0 rounded-full bg-[#f2eee6]" /> {g.players.white}
                {g.result === "1-0" && <span className="text-xs text-ok">✓</span>}
              </div>
              <div className={`flex items-center gap-2 truncate ${g.result === "0-1" ? "font-semibold" : "text-text/80"}`}>
                <span className="size-2.5 shrink-0 rounded-full bg-black ring-1 ring-muted/60" /> {g.players.black}
                {g.result === "0-1" && <span className="text-xs text-ok">✓</span>}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {opponent && <Avatar player={{ id: opponent, display_name: opponent, username: "", avatar_url: null }} size="sm" />}
              <span className="truncate font-semibold">{g.title}</span>
            </div>
          )}
          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted">
            <span>{timeFmt.format(new Date(g.playedAt))}</span>
            <span>· {MODE_LABEL[g.mode]}</span>
            {g.timeControl && <span>· ⏱ {g.timeControl}</span>}
            <span>· {Math.ceil(g.plies / 2)} langkah</span>
            {g.termination && <span>· {TERMINATION_LABEL[g.termination]}</span>}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${g.players ? "bg-surface-2 text-text" : o.pill}`}>
            {g.players ? (g.result === "1/2-1/2" ? "½–½" : g.result) : o.label}
          </span>
          <span className="text-xs text-muted transition group-hover:text-gold">Putar ulang →</span>
        </div>
      </Link>
    </li>
  );
}

function Empty({ all }: { all: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <div className="text-5xl opacity-60">♚</div>
      <p className="mt-3 font-medium">{all ? `Belum ada game yang selesai dalam ${SHARED_HISTORY_DAYS} hari terakhir.` : "Belum ada permainan yang tercatat."}</p>
      <Link href={all ? "/challenge" : "/play/local"} className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-on-accent">
        {all ? "Tantang teman" : "Mulai main"}
      </Link>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-64 animate-pulse rounded-3xl bg-surface" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
      ))}
    </div>
  );
}
