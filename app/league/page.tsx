import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";
import { timeControlLabel } from "@/lib/online";
import type { LeagueStatus } from "@/lib/league/types";
import { StatusBadge } from "@/components/league/status-badge";
import { formatDateTime } from "@/lib/league/time";

export const metadata: Metadata = { title: "Liga" };

export default function LeaguesPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">Liga</h1>
            <p className="mt-2 max-w-xl text-muted">
              Round-robin antar anggota: daftar, jadwal diacak (tabel Berger), main sesuai jadwal, klasemen otomatis.
            </p>
          </div>
          <Link href="/league/new" className="rounded-xl bg-gold px-4 py-3 font-semibold text-on-accent transition hover:bg-gold-strong">
            + Buat liga
          </Link>
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
          <LeagueList />
        </Suspense>
      </main>
    </>
  );
}

type Row = {
  id: string;
  name: string;
  status: LeagueStatus;
  base_ms: number;
  inc_ms: number;
  schedule_mode: "dated" | "session";
  registration_until: string;
  first_round_at: string;
  max_players: number;
  created_by: string;
  creator: { display_name: string } | null;
  league_members: { player_id: string; status: string }[];
};

const GROUPS: { title: string; statuses: LeagueStatus[] }[] = [
  { title: "Pendaftaran & persiapan", statuses: ["registration", "pairing"] },
  { title: "Sedang berjalan", statuses: ["active"] },
  { title: "Selesai", statuses: ["finished"] },
];

async function LeagueList() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  const { data } = await supabase
    .from("leagues")
    .select(
      "id, name, status, base_ms, inc_ms, schedule_mode, registration_until, first_round_at, max_players, created_by, creator:profiles!leagues_created_by_fkey(display_name), league_members(player_id, status)",
    )
    .neq("status", "cancelled")
    .order("first_round_at", { ascending: false })
    .limit(60);
  const leagues = (data ?? []) as unknown as Row[];

  if (leagues.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
        Belum ada liga. Jadilah yang pertama membuat liga.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {GROUPS.map((g) => {
        const items = leagues.filter((l) => g.statuses.includes(l.status));
        if (items.length === 0) return null;
        return (
          <section key={g.title}>
            <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted">{g.title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map((l) => {
                const count = l.league_members.filter((m) => m.status === "registered").length;
                const joined = l.league_members.some((m) => m.player_id === me);
                return (
                  <li key={l.id}>
                    <Link
                      href={`/league/${l.id}`}
                      className="block h-full rounded-2xl border border-line bg-surface p-4 transition hover:border-gold/60 hover:bg-surface-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{l.name}</h3>
                        <StatusBadge status={l.status} />
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {timeControlLabel(l.base_ms, l.inc_ms)} · {l.schedule_mode === "dated" ? "per tanggal" : "satu sesi"} ·{" "}
                        {count}/{l.max_players} peserta
                      </p>
                      <p className="mt-2 text-xs text-muted">
                        {l.status === "registration"
                          ? `Daftar s.d. ${formatDateTime(l.registration_until)}`
                          : `Mulai ${formatDateTime(l.first_round_at)}`}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        {joined && <span className="rounded-full bg-ok/15 px-2 py-0.5 text-ok">Anda peserta</span>}
                        {l.created_by === me && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-gold">Anda pengelola</span>}
                        <span className="text-muted">oleh {l.creator?.display_name ?? "—"}</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
