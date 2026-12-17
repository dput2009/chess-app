"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { RealtimeClient, type RealtimeChannel } from "@supabase/supabase-js";
import { Avatar } from "@/components/league/league-ui";
import { createClient } from "@/lib/supabase/client";
import type { PlayerInfo } from "@/lib/online";

type Game = { id: string; players: string[] };
type State = { watchers: Record<string, string[]>; profiles: Record<string, PlayerInfo>; me: string };

const Ctx = createContext<State>({ watchers: {}, profiles: {}, me: "" });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Lebih dari ini diringkas menjadi "+N lainnya". */
const MAX_NAMES = 8;

/**
 * Membaca siapa yang sedang membuka tiap game live (presence channel `game:<id>`), tanpa ikut tercatat sebagai penonton.
 *
 * Sengaja memakai koneksi realtime sendiri, bukan klien bersama: klien bersama memakai ulang channel bernama sama,
 * sehingga pindah dari halaman ini ke /game/<id> bisa mengembalikan channel yang sedang ditutup dan papan tidak
 * menerima langkah lagi.
 */
export function LiveWatchersProvider({ games, me, children }: { games: Game[]; me: string; children: React.ReactNode }) {
  const [present, setPresent] = useState<Record<string, string[]>>({});
  const [profiles, setProfiles] = useState<Record<string, PlayerInfo>>({});
  const client = useRef<RealtimeClient | null>(null);
  const channels = useRef(new Map<string, RealtimeChannel>());
  const requested = useRef(new Set<string>());

  useEffect(() => {
    const open = channels.current;
    return () => {
      open.clear();
      void client.current?.disconnect();
      client.current = null;
    };
  }, []);

  // Daftar game diperbarui berkala oleh server: hanya selisihnya yang dibuka atau ditutup.
  const key = games.map((g) => g.id).join(",");
  useEffect(() => {
    const ids = new Set(key ? key.split(",") : []);
    for (const [id, ch] of channels.current) {
      if (ids.has(id)) continue;
      channels.current.delete(id);
      void client.current?.removeChannel(ch);
    }
    for (const id of ids) {
      if (channels.current.has(id)) continue;
      client.current ??= new RealtimeClient(`${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, "ws").replace(/\/+$/, "")}/realtime/v1`, {
        params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      });
      const ch = client.current.channel(`game:${id}`);
      channels.current.set(id, ch);
      ch.on("presence", { event: "sync" }, () => {
        const users = Object.keys(ch.presenceState()).filter((u) => UUID.test(u));
        setPresent((prev) => ({ ...prev, [id]: users }));
      }).subscribe();
    }
  }, [key]);

  const watchers = useMemo(
    () => Object.fromEntries(games.filter((g) => present[g.id]).map((g) => [g.id, present[g.id].filter((u) => !g.players.includes(u))])),
    [games, present],
  );

  // Nama, username, dan foto saja; email tidak pernah diambil
  useEffect(() => {
    const missing = [...new Set(Object.values(watchers).flat())].filter((u) => !requested.current.has(u));
    if (missing.length === 0) return;
    for (const u of missing) requested.current.add(u);
    void createClient()
      .from("profiles")
      .select("id, display_name, username, avatar_url")
      .in("id", missing)
      .then(({ data }) => {
        if (data) setProfiles((prev) => ({ ...prev, ...Object.fromEntries(data.map((p) => [p.id, p as PlayerInfo])) }));
        else for (const u of missing) requested.current.delete(u);
      });
  }, [watchers]);

  const value = useMemo(() => ({ watchers, profiles, me }), [watchers, profiles, me]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Baris penonton di kartu game live. */
export function LiveWatchers({ gameId }: { gameId: string }) {
  const { watchers, profiles, me } = useContext(Ctx);
  const ids = watchers[gameId];
  const row = "flex min-h-7 items-center gap-2 border-t border-line/60 pt-2 text-xs";

  if (!ids || ids.length === 0) {
    return <div className={`${row} text-muted`}>👁 {ids ? "Belum ada penonton" : "…"}</div>;
  }
  const list = ids
    .map((id) => ({ id, name: (profiles[id]?.display_name ?? "Memuat…") + (id === me ? " (Anda)" : "") }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  const rest = list.length - MAX_NAMES;
  return (
    <div className={row} title={`Sedang menonton: ${list.map((w) => w.name).join(", ")}`}>
      <span className="shrink-0 self-start pt-1 text-muted">👁 {ids.length} menonton</span>
      <span className="flex shrink-0 -space-x-2 self-start" aria-hidden>
        {list.slice(0, 3).map((w) => (
          <Avatar key={w.id} player={profiles[w.id]} size="sm" />
        ))}
      </span>
      <span className="min-w-0 flex-1 break-words">
        {list
          .slice(0, MAX_NAMES)
          .map((w) => w.name)
          .join(", ")}
        {rest > 0 && <span className="text-muted"> +{rest} lainnya</span>}
      </span>
    </div>
  );
}
