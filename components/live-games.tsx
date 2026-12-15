import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isStillLive, timeControlLabel } from "@/lib/online";
import { isoFromNow } from "@/lib/league/time";

type Row = {
  id: string;
  status: string;
  ply: number;
  white_ms: number;
  black_ms: number;
  last_move_at: string | null;
  base_ms: number;
  inc_ms: number;
  started_at: string | null;
  comments_enabled: boolean;
  white: { display_name: string } | null;
  black: { display_name: string } | null;
  fixture: { round: number; league: { name: string } | null } | null;
};

/** Game orang lain yang sedang berlangsung: bisa ditonton & dikomentari (bila diizinkan pembuatnya). */
export async function LiveGames({ limit = 5, compact = true }: { limit?: number; compact?: boolean }) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const { data } = await supabase
    .from("games")
    .select(
      "id, status, ply, white_ms, black_ms, last_move_at, base_ms, inc_ms, started_at, comments_enabled, white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name), fixture:league_fixtures!games_league_fixture_id_fkey(round, league:leagues(name))",
    )
    .eq("status", "active")
    .neq("white_id", me)
    .neq("black_id", me)
    .order("last_move_at", { ascending: false, nullsFirst: false })
    .limit(100);

  const now = Date.parse(isoFromNow(0));
  const games = ((data ?? []) as unknown as Row[]).filter((g) => isStillLive(g, now));
  if (compact && games.length === 0) return null;
  const shown = games.slice(0, limit);

  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-muted">
          <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden />
          Sedang live
        </h2>
        {compact && games.length > limit && (
          <Link href="/live" className="ml-auto text-sm text-gold hover:underline">
            Lihat semua →
          </Link>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Belum ada game yang sedang berlangsung. Buat tantangan dan bagikan tautannya!
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {shown.map((g) => (
            <li key={g.id}>
              <Link href={`/game/${g.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                <span className="text-xl text-gold" aria-hidden>
                  👁
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {g.white?.display_name ?? "Putih"} <span className="text-muted">vs</span> {g.black?.display_name ?? "Hitam"}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {g.fixture?.league ? `${g.fixture.league.name} · Ronde ${g.fixture.round} · ` : ""}
                    {timeControlLabel(g.base_ms, g.inc_ms)} · {Math.ceil(g.ply / 2)} langkah
                    {g.comments_enabled ? " · 💬 komentar" : ""}
                  </div>
                </div>
                <span className="shrink-0 text-xs font-medium text-gold">Tonton</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
