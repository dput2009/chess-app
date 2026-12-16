import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { sideToMove } from "@/lib/chess/clock";
import { timeControlLabel } from "@/lib/online";

type Row = {
  id: string;
  status: "waiting" | "active";
  white_id: string | null;
  black_id: string | null;
  ply: number;
  base_ms: number;
  inc_ms: number;
  created_at: string;
  white: { display_name: string } | null;
  black: { display_name: string } | null;
};

/** Game milik saya yang sedang menunggu lawan atau berlangsung. */
export async function ActiveGames() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const { data } = await supabase
    .from("games")
    .select(
      "id, status, white_id, black_id, ply, base_ms, inc_ms, created_at, white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name)",
    )
    .or(`white_id.eq.${me},black_id.eq.${me}`)
    .in("status", ["waiting", "active"])
    .order("created_at", { ascending: false })
    .limit(10);

  const games = (data ?? []) as unknown as Row[];
  if (games.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted">Game berjalan</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {games.map((g) => {
          const myColor = g.white_id === me ? "w" : "b";
          const opponent = myColor === "w" ? g.black?.display_name : g.white?.display_name;
          const myTurn = g.status === "active" && sideToMove(g.ply) === myColor;
          return (
            <li key={g.id}>
              <Link href={`/game/${g.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                <span className="text-xl text-gold">{myColor === "w" ? "♔" : "♚"}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {g.status === "waiting" ? "Menunggu lawan menerima" : `vs ${opponent ?? "lawan"}`}
                  </div>
                  <div className="text-xs text-muted">
                    {timeControlLabel(g.base_ms, g.inc_ms)} · {Math.ceil(g.ply / 2)} langkah
                  </div>
                </div>
                {myTurn ? (
                  <span className="rounded-full bg-gold px-2.5 py-0.5 text-xs font-semibold text-on-accent">Giliran Anda</span>
                ) : (
                  <span className="text-xs text-muted">{g.status === "waiting" ? "Bagikan tautan" : "Giliran lawan"}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
