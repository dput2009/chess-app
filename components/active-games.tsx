import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { sideToMove } from "@/lib/chess/clock";
import { timeControlLabel } from "@/lib/online";
import { Avatar } from "@/components/league/league-ui";
import { MiniBoard } from "@/components/ui/mini-board";
import { SectionTitle } from "@/components/ui/page-hero";

type Person = { id: string; display_name: string; username: string; avatar_url: string | null };
type Row = {
  id: string;
  status: "waiting" | "active";
  white_id: string | null;
  black_id: string | null;
  fen: string | null;
  ply: number;
  base_ms: number;
  inc_ms: number;
  created_at: string;
  white: Person | null;
  black: Person | null;
};

/** Game milik saya yang sedang menunggu lawan atau berlangsung. */
export async function ActiveGames() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const person = "id, display_name, username, avatar_url";
  const { data } = await supabase
    .from("games")
    .select(
      `id, status, white_id, black_id, fen, ply, base_ms, inc_ms, created_at, white:profiles!games_white_id_fkey(${person}), black:profiles!games_black_id_fkey(${person})`,
    )
    .or(`white_id.eq.${me},black_id.eq.${me}`)
    .in("status", ["waiting", "active"])
    .order("created_at", { ascending: false })
    .limit(10);

  const games = (data ?? []) as unknown as Row[];
  if (games.length === 0) return null;

  return (
    <section className="mb-10">
      <SectionTitle>Game Anda yang berjalan</SectionTitle>
      <ul className="grid gap-3 sm:grid-cols-2">
        {games.map((g) => {
          const myColor = g.white_id === me ? "w" : "b";
          const opponent = myColor === "w" ? g.black : g.white;
          const myTurn = g.status === "active" && sideToMove(g.ply) === myColor;
          return (
            <li key={g.id}>
              <Link
                href={`/game/${g.id}`}
                className={`group flex items-center gap-4 rounded-2xl border p-3 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/30 ${
                  myTurn ? "border-gold/70 bg-gradient-to-r from-gold/[0.12] to-surface" : "border-line bg-surface hover:border-gold/50"
                }`}
              >
                <MiniBoard fen={g.fen} flip={myColor === "b"} className="w-24 shrink-0 sm:w-28" />
                <div className="min-w-0 flex-1">
                  {g.status === "waiting" ? (
                    <div className="font-semibold">Menunggu lawan</div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Avatar player={opponent ?? undefined} size="sm" />
                      <span className="truncate font-semibold">vs {opponent?.display_name ?? "lawan"}</span>
                    </div>
                  )}
                  <div className="mt-1 text-xs text-muted">
                    Anda {myColor === "w" ? "♔ putih" : "♚ hitam"} · {timeControlLabel(g.base_ms, g.inc_ms)} · {Math.ceil(g.ply / 2)} langkah
                  </div>
                  <div className="mt-3">
                    {myTurn ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-bold text-on-accent">
                        <span className="size-1.5 animate-pulse rounded-full bg-on-accent" /> Giliran Anda
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">{g.status === "waiting" ? "Bagikan tautan undangan" : "Menunggu lawan jalan"}</span>
                    )}
                  </div>
                </div>
                <span className="text-muted transition group-hover:translate-x-0.5 group-hover:text-gold">→</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
