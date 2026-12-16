import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, isoFromNow } from "@/lib/league/time";

type Row = {
  id: string;
  round: number;
  status: "scheduled" | "open";
  white_id: string;
  black_id: string;
  scheduled_at: string | null;
  opens_at: string | null;
  league: { name: string } | null;
  white: { display_name: string } | null;
  black: { display_name: string } | null;
};

/** Lobby: room liga saya yang sedang dibuka, dan pertandingan dalam 24 jam ke depan. */
export async function LeagueAlerts() {
  await connection();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const soon = isoFromNow(24);
  const nowIso = isoFromNow(0);
  const { data } = await supabase
    .from("league_fixtures")
    .select(
      "id, round, status, white_id, black_id, scheduled_at, opens_at, league:leagues(name), white:profiles!league_fixtures_white_id_fkey(display_name), black:profiles!league_fixtures_black_id_fkey(display_name)",
    )
    .or(`white_id.eq.${me},black_id.eq.${me}`)
    .or(`status.eq.open,and(status.eq.scheduled,scheduled_at.lte.${soon})`)
    .order("scheduled_at", { ascending: true })
    .limit(5);
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return null;

  return (
    <section className="mb-8 space-y-2">
      {rows.map((f) => {
        const opponent = f.white_id === me ? f.black?.display_name : f.white?.display_name;
        // room dianggap terbuka begitu jam bukanya lewat (cron menandai "open" ≤ 1 menit kemudian)
        const open = f.status === "open" || (f.opens_at !== null && f.opens_at <= nowIso);
        return (
          <Link
            key={f.id}
            href={`/match/${f.id}`}
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition ${
              open ? "border-gold bg-gold/15 hover:bg-gold/20" : "border-line bg-surface hover:bg-surface-2"
            }`}
          >
            <span className="text-2xl">{open ? "🔔" : "📅"}</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{open ? "Room liga Anda dibuka!" : "Pertandingan liga segera"}</div>
              <div className="truncate text-sm">
                vs {opponent ?? "lawan"} · {f.league?.name} · R{f.round}
              </div>
              {f.scheduled_at && <div className="truncate text-xs text-muted">{formatDateTime(f.scheduled_at)}</div>}
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${open ? "bg-gold text-on-accent" : "text-muted"}`}>
              {open ? "Masuk" : "Lihat"}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
