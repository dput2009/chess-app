import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";
import { timeControlLabel } from "@/lib/online";
import type { LeagueStatus } from "@/lib/league/types";
import { StatusBadge } from "@/components/league/status-badge";
import { Avatar } from "@/components/league/league-ui";
import { PageHero, SectionTitle } from "@/components/ui/page-hero";
import { formatDateTime } from "@/lib/league/time";

export const metadata: Metadata = { title: "Liga" };

export default function LeaguesPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">
        <PageHero
          eyebrow="Kompetisi"
          title="Liga"
          subtitle="Round-robin antar anggota: daftar, jadwal diacak (tabel Berger), main sesuai jadwal, klasemen otomatis."
          icon="♛"
          action={
            <Link href="/league/new" className="rounded-xl bg-gold px-5 py-3 font-semibold text-on-accent shadow-lg shadow-gold/20 transition hover:bg-gold-strong">
              + Buat liga
            </Link>
          }
        />
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
          <LeagueList />
        </Suspense>
      </main>
    </>
  );
}

type Person = { id: string; display_name: string; username: string; avatar_url: string | null };
type Row = {
  id: string;
  name: string;
  status: LeagueStatus;
  base_ms: number;
  inc_ms: number;
  double_round_robin: boolean;
  schedule_mode: "dated" | "session";
  registration_until: string;
  first_round_at: string;
  max_players: number;
  created_by: string;
  creator: { display_name: string } | null;
  league_members: { player_id: string; status: string; player: Person | null }[];
  league_fixtures: { status: string; round: number }[];
};

const GROUPS: { title: string; statuses: LeagueStatus[] }[] = [
  { title: "Sedang berjalan", statuses: ["active"] },
  { title: "Pendaftaran & persiapan", statuses: ["registration", "pairing"] },
  { title: "Selesai", statuses: ["finished"] },
];

async function LeagueList() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  const { data } = await supabase
    .from("leagues")
    .select(
      "id, name, status, base_ms, inc_ms, double_round_robin, schedule_mode, registration_until, first_round_at, max_players, created_by, creator:profiles!leagues_created_by_fkey(display_name), league_members(player_id, status, player:profiles(id, display_name, username, avatar_url)), league_fixtures(status, round)",
    )
    .neq("status", "cancelled")
    .order("first_round_at", { ascending: false })
    .limit(60);
  const leagues = (data ?? []) as unknown as Row[];

  if (leagues.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
        <div className="text-5xl opacity-60">♛</div>
        <p className="mt-3 font-medium">Belum ada liga</p>
        <p className="mt-1 text-sm text-muted">Jadilah yang pertama membuat liga dan ajak teman-teman.</p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {GROUPS.map((g) => {
        const items = leagues.filter((l) => g.statuses.includes(l.status));
        if (items.length === 0) return null;
        return (
          <section key={g.title}>
            <SectionTitle>
              {g.title} <span className="rounded-full bg-surface-2 px-2 text-xs normal-case tracking-normal">{items.length}</span>
            </SectionTitle>
            <ul className="grid gap-4 sm:grid-cols-2">
              {items.map((l) => (
                <li key={l.id}>
                  <LeagueCard l={l} me={me} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function LeagueCard({ l, me }: { l: Row; me: string | undefined }) {
  const members = l.league_members.filter((m) => m.status === "registered");
  const joined = l.league_members.some((m) => m.player_id === me);
  const total = l.league_fixtures.length;
  const done = l.league_fixtures.filter((f) => ["done", "forfeit", "annulled"].includes(f.status)).length;
  const rounds = new Set(l.league_fixtures.map((f) => f.round)).size;
  const pending = l.league_fixtures.filter((f) => !["done", "forfeit", "annulled"].includes(f.status)).map((f) => f.round);
  const liveRound = pending.length ? Math.min(...pending) : rounds;
  const fill = l.status === "active" || l.status === "finished" ? (total ? done / total : 0) : members.length / l.max_players;

  return (
    <Link
      href={`/league/${l.id}`}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-xl hover:shadow-black/30 ${
        joined ? "border-gold/40" : "border-line"
      }`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(360px_140px_at_0%_0%,rgba(224,168,79,0.10),transparent_70%)] opacity-0 transition group-hover:opacity-100" />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="font-display text-xl font-semibold leading-tight">{l.name}</h3>
        <StatusBadge status={l.status} />
      </div>
      <div className="relative mt-3 flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-full border border-line bg-ink/40 px-2 py-0.5">⏱ {timeControlLabel(l.base_ms, l.inc_ms)}</span>
        <span className="rounded-full border border-line bg-ink/40 px-2 py-0.5">{l.double_round_robin ? "Double RR" : "Round-robin"}</span>
        <span className="rounded-full border border-line bg-ink/40 px-2 py-0.5">{l.schedule_mode === "dated" ? "Per tanggal" : "Satu sesi"}</span>
      </div>

      <div className="relative mt-4 flex items-center gap-3">
        <div className="flex -space-x-2">
          {members.slice(0, 6).map((m) => (
            <span key={m.player_id} className="rounded-full ring-2 ring-surface">
              <Avatar player={m.player ?? undefined} size="sm" />
            </span>
          ))}
          {members.length > 6 && (
            <span className="grid size-6 place-items-center rounded-full bg-surface-2 text-[10px] text-muted ring-2 ring-surface">+{members.length - 6}</span>
          )}
        </div>
        <span className="text-xs text-muted">
          {members.length}/{l.max_players} peserta
        </span>
      </div>

      <div className="relative mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-muted">
          <span>
            {l.status === "registration"
              ? `Daftar s.d. ${formatDateTime(l.registration_until)}`
              : l.status === "active"
                ? `Ronde ${liveRound} dari ${rounds}`
                : l.status === "finished"
                  ? "Liga selesai"
                  : `Mulai ${formatDateTime(l.first_round_at)}`}
          </span>
          {(l.status === "active" || l.status === "finished") && total > 0 && (
            <span>
              {done}/{total} game
            </span>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-ink/60">
          <div
            className={`h-full rounded-full ${l.status === "registration" ? "bg-ok/60" : "bg-gradient-to-r from-gold/70 to-gold-strong"}`}
            style={{ width: `${Math.round(fill * 100)}%` }}
          />
        </div>
      </div>

      <div className="relative mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs">
        {joined && <span className="rounded-full bg-ok/15 px-2 py-0.5 font-medium text-ok">✓ Anda peserta</span>}
        {l.created_by === me && <span className="rounded-full bg-gold/15 px-2 py-0.5 font-medium text-gold">Anda pengelola</span>}
        <span className="text-muted">oleh {l.creator?.display_name ?? "—"}</span>
        <span className="ml-auto font-semibold text-gold transition group-hover:translate-x-0.5">Buka →</span>
      </div>
    </Link>
  );
}
