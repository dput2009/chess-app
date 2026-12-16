"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/online";

type Comment = { id: number; game_id: string; author_id: string; body: string; created_at: string };

const COLUMNS = "id, game_id, author_id, body, created_at";
const MAX = 300;
const timeFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

interface Props {
  gameId: string;
  me: string;
  /** Status game: komentar hanya bisa dikirim saat active / finished. */
  status: "waiting" | "active" | "finished" | "aborted";
  enabled: boolean;
  canModerate: boolean;
  whiteId: string | null;
  blackId: string | null;
  /** Nama yang sudah diketahui (pemain). Nama penonton dimuat saat dibutuhkan. */
  knownNames: Record<string, string>;
  /** Dipanggil setelah pengaturan komentar diubah (muat ulang baris game). */
  onSettingChanged: () => void;
}

/** Komentar live: penonton & pemain, realtime. Pembuat game / pengelola liga / admin bisa menyalakan-mematikan. */
export function GameComments({ gameId, me, status, enabled, canModerate, whiteId, blackId, knownNames, onSettingChanged }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [comments, setComments] = useState<Comment[]>([]);
  const [names, setNames] = useState<Record<string, string>>(knownNames);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [toggling, setToggling] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // ikuti komentar terbaru selama pengguna tidak menggulir ke atas

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("game_comments")
      .select(COLUMNS)
      .eq("game_id", gameId)
      .order("id", { ascending: false })
      .limit(100);
    if (data) setComments((data as Comment[]).reverse());
  }, [gameId, supabase]);

  useEffect(() => {
    let retry: number | undefined;
    const channel = supabase
      .channel(`comments:${gameId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_comments", filter: `game_id=eq.${gameId}` }, (p) => {
        const c = p.new as Comment;
        setComments((prev) => (prev.some((x) => x.id === c.id) ? prev : [...prev, c].slice(-200)));
      })
      // DELETE tidak bisa difilter (RLS) → cocokkan id saja
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "game_comments" }, (p) => {
        const id = (p.old as { id?: number }).id;
        if (id !== undefined) setComments((prev) => prev.filter((x) => x.id !== id));
      })
      .subscribe((s) => {
        if (s !== "SUBSCRIBED") return;
        void load();
        // Event tepat setelah SUBSCRIBED bisa terlewat (filter server belum siap) → muat ulang sekali lagi
        window.clearTimeout(retry);
        retry = window.setTimeout(() => void load(), 3000);
      });
    return () => {
      window.clearTimeout(retry);
      void supabase.removeChannel(channel);
    };
  }, [gameId, load, supabase]);

  // Muat nama penulis yang belum dikenal
  useEffect(() => {
    const missing = [...new Set(comments.map((c) => c.author_id))].filter((id) => !(id in names));
    if (missing.length === 0) return;
    void supabase
      .from("profiles")
      .select("id, display_name")
      .in("id", missing)
      .then(({ data }) => {
        const found = Object.fromEntries((data ?? []).map((p) => [p.id, p.display_name as string]));
        setNames((prev) => ({ ...prev, ...Object.fromEntries(missing.map((id) => [id, found[id] ?? "Pemain"])) }));
      });
  }, [comments, names, supabase]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [comments]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const { error: err } = await supabase.rpc("post_comment", { p_game_id: gameId, p_body: body });
    setSending(false);
    if (err) setError(friendlyError(err.message));
    else {
      setDraft("");
      stick.current = true;
      void load();
    }
  }

  async function remove(id: number) {
    const { error: err } = await supabase.rpc("delete_comment", { p_id: id });
    if (err) setError(friendlyError(err.message));
    else setComments((prev) => prev.filter((x) => x.id !== id));
  }

  async function toggle() {
    setToggling(true);
    const { error: err } = await supabase.rpc("set_game_comments", { p_game_id: gameId, p_enabled: !enabled });
    setToggling(false);
    if (err) setError(friendlyError(err.message));
    else onSettingChanged();
  }

  const canPost = enabled && (status === "active" || status === "finished");

  return (
    <section aria-label="Komentar live" className="flex min-h-0 flex-col border-t border-line">
      <div className="flex items-center gap-2 px-4 py-2">
        <h2 className="flex-1 text-sm font-semibold">
          💬 Komentar live <span className="font-normal text-muted">({comments.length})</span>
        </h2>
        {canModerate && (
          <button
            type="button"
            onClick={toggle}
            disabled={toggling}
            className="rounded-lg px-2 py-1.5 text-xs text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-50"
          >
            {enabled ? "Matikan komentar" : "Nyalakan komentar"}
          </button>
        )}
      </div>

      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="max-h-56 min-h-16 overflow-y-auto px-4 text-sm lg:h-48 lg:max-h-none"
      >
        {comments.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            {enabled ? "Belum ada komentar. Jadilah yang pertama!" : "Komentar dinonaktifkan."}
          </p>
        ) : (
          <ul className="space-y-1.5 py-1">
            {comments.map((c) => {
              const badge = c.author_id === whiteId ? "♔ " : c.author_id === blackId ? "♚ " : "";
              return (
                <li key={c.id} className="group flex gap-2">
                  <div className="min-w-0 flex-1 break-words">
                    <span className={`font-medium ${c.author_id === me ? "text-gold" : ""}`}>
                      {badge}
                      {names[c.author_id] ?? "…"}
                    </span>{" "}
                    <span className="text-[11px] text-muted">{timeFmt.format(new Date(c.created_at))}</span>
                    <div className="whitespace-pre-wrap">{c.body}</div>
                  </div>
                  {(c.author_id === me || canModerate) && (
                    <button
                      type="button"
                      onClick={() => void remove(c.id)}
                      aria-label="Hapus komentar"
                      title="Hapus komentar"
                      className="self-start rounded px-1.5 text-xs text-muted opacity-60 transition hover:text-danger group-hover:opacity-100"
                    >
                      ✕
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error && <p className="px-4 pb-1 text-xs text-danger">{error}</p>}
      {canPost ? (
        <form onSubmit={send} className="flex gap-2 border-t border-line p-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
            maxLength={MAX}
            placeholder="Tulis komentar…"
            aria-label="Tulis komentar"
            className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2.5 text-base sm:py-2 sm:text-sm"
          />
          <button
            disabled={sending || !draft.trim()}
            className="shrink-0 rounded-lg bg-gold px-4 text-sm font-medium text-on-accent transition hover:bg-gold-strong disabled:opacity-50"
          >
            Kirim
          </button>
        </form>
      ) : (
        <p className="border-t border-line px-4 py-2 text-xs text-muted">
          {!enabled ? "Komentar dinonaktifkan untuk game ini." : "Komentar dibuka setelah game dimulai."}
        </p>
      )}
    </section>
  );
}
