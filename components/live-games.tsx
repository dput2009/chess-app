import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isStillLive, timeControlLabel } from "@/lib/online";
import { clockState, formatClock, sideToMove } from "@/lib/chess/clock";
import { isoFromNow } from "@/lib/league/time";
import { Avatar } from "@/components/league/league-ui";
import { LiveWatchers, LiveWatchersProvider } from "@/components/live-watchers";
import { MiniBoard } from "@/components/ui/mini-board";
import { SectionTitle } from "@/components/ui/page-hero";

type Person = { id: string; display_name: string; username: string; avatar_url: string | null };
type Row = {
  id: string;
  status: string;
  fen: string | null;
  ply: number;
  white_ms: number;
  black_ms: number;
  last_move_at: string | null;
  base_ms: number;
  inc_ms: number;
  started_at: string | null;
  comments_enabled: boolean;
  white: Person | null;
  black: Person | null;
  fixture: { round: number; league: { name: string } | null } | null;
};

/** Game orang lain yang sedang berlangsung: bisa ditonton & dikomentari (bila diizinkan pembuatnya). */
export async function LiveGames({ limit = 5, compact = true }: { limit?: number; compact?: boolean }) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const person = "id, display_name, username, avatar_url";
  const { data } = await supabase
    .from("games")
    .select(
      `id, status, fen, ply, white_ms, black_ms, last_move_at, base_ms, inc_ms, started_at, comments_enabled, white:profiles!games_white_id_fkey(${person}), black:profiles!games_black_id_fkey(${person}), fixture:league_fixtures!games_league_fixture_id_fkey(round, league:leagues(name))`,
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
  const cards = (
    <ul className={compact ? "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
      {shown.map((g) => (
        <li key={g.id} className={compact ? "w-64 shrink-0 snap-start" : ""}>
          <LiveCard g={g} now={now} watchers={!compact} />
        </li>
      ))}
    </ul>
  );

  return (
    <section className="mb-10">
      <SectionTitle
        action={
          compact && games.length > 0 ? (
            <Link href="/live" className="text-sm text-gold hover:underline">
              Lihat semua ({games.length}) →
            </Link>
          ) : null
        }
      >
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-danger" />
        </span>
        Sedang live
      </SectionTitle>
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-4 py-14 text-center">
          <div className="text-4xl opacity-60">👁</div>
          <p className="mt-3 font-medium">Belum ada game yang sedang berlangsung</p>
          <p className="mt-1 text-sm text-muted">Buat tantangan dan bagikan tautannya ke teman.</p>
          <Link href="/challenge" className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-on-accent">
            Tantang teman
          </Link>
        </div>
      ) : compact ? (
        cards
      ) : (
        // Nama penonton hanya di halaman Live: beranda tidak perlu membuka koneksi realtime tambahan
        <LiveWatchersProvider me={me} games={shown.map((g) => ({ id: g.id, players: [g.white?.id, g.black?.id].filter((x): x is string => Boolean(x)) }))}>
          {cards}
        </LiveWatchersProvider>
      )}
    </section>
  );
}

function PlayerLine({ p, ms, side, toMove, running }: { p: Person | null; ms: number; side: "w" | "b"; toMove: boolean; running: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar player={p ?? undefined} size="sm" />
      <span className={`min-w-0 flex-1 truncate text-sm ${toMove ? "font-semibold" : "text-text/85"}`}>{p?.display_name ?? (side === "w" ? "Putih" : "Hitam")}</span>
      <span
        className={`rounded-md px-1.5 py-0.5 font-mono text-xs tabular ${
          ms < 30_000 ? "bg-danger text-white" : running ? "bg-gold text-on-accent" : side === "w" ? "bg-[#f2eee6] text-[#14161a]" : "bg-[#14161a] text-[#f2eee6]"
        }`}
      >
        {formatClock(ms)}
      </span>
    </div>
  );
}

function LiveCard({ g, now, watchers }: { g: Row; now: number; watchers: boolean }) {
  const clock = clockState(g, now);
  const turn = sideToMove(g.ply);
  return (
    <Link href={`/game/${g.id}`} className="group block h-full overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-xl hover:shadow-black/30">
      <div className="relative bg-ink/50 p-3">
        <MiniBoard fen={g.fen} />
        <span className="absolute left-5 top-5 flex items-center gap-1.5 rounded-full bg-danger px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
          <span className="size-1.5 animate-pulse rounded-full bg-white" />
          Live
        </span>
        {g.fixture?.league && (
          <span className="absolute right-5 top-5 max-w-[60%] truncate rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-medium text-gold backdrop-blur">
            ♛ {g.fixture.league.name} · R{g.fixture.round}
          </span>
        )}
      </div>
      <div className="space-y-2 p-3">
        <PlayerLine p={g.black} ms={clock.blackMs} side="b" toMove={turn === "b"} running={clock.running === "b"} />
        <PlayerLine p={g.white} ms={clock.whiteMs} side="w" toMove={turn === "w"} running={clock.running === "w"} />
        {watchers && <LiveWatchers gameId={g.id} />}
        <div className="flex items-center gap-2 border-t border-line/60 pt-2 text-xs text-muted">
          <span>⏱ {timeControlLabel(g.base_ms, g.inc_ms)}</span>
          <span>· {Math.ceil(g.ply / 2)} langkah</span>
          {g.comments_enabled && <span>· 💬</span>}
          <span className="ml-auto font-medium text-gold transition group-hover:translate-x-0.5">Tonton →</span>
        </div>
      </div>
    </Link>
  );
}
