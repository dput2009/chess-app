"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PushPrompt } from "@/components/push-prompt";
import { createClient } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useOrigin } from "@/lib/use-origin";
import { friendlyError, timeControlLabel, type PlayerInfo } from "@/lib/online";
import { FIXTURE_COLUMNS, type FixtureRow, type LeagueRow } from "@/lib/league/types";
import { fixturePhase, formatCountdown, formatDateTime, formatTime } from "@/lib/league/time";

interface Props {
  me: string;
  initial: FixtureRow;
  league: LeagueRow;
  players: Record<string, PlayerInfo>;
}

/** Room pertandingan liga: hitung mundur → Hadir → game dimulai saat keduanya hadir. */
export function MatchRoom({ me, initial, league, players }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const touched = useRef<Set<string>>(new Set());
  const now = useNow(1000);
  const myColor = f.white_id === me ? "w" : f.black_id === me ? "b" : null;
  const iCheckedIn = myColor === "w" ? Boolean(f.white_checkin_at) : myColor === "b" ? Boolean(f.black_checkin_at) : false;

  const refetch = useCallback(async () => {
    const { data } = await supabase.from("league_fixtures").select(FIXTURE_COLUMNS).eq("id", f.id).maybeSingle();
    if (data) setF(data as FixtureRow);
  }, [f.id, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`fixture:${f.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "league_fixtures", filter: `id=eq.${f.id}` }, (p) =>
        setF(p.new as FixtureRow),
      )
      .subscribe((status) => status === "SUBSCRIBED" && void refetch());
    const onVisible = () => document.visibilityState === "visible" && void refetch();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [f.id, refetch, supabase]);

  // Game dimulai → pindah ke papan
  useEffect(() => {
    if (f.status === "playing" && f.game_id) router.replace(`/game/${f.game_id}`);
  }, [f.game_id, f.status, router]);

  const phase = now === null ? null : fixturePhase(f, league, now);

  // Saat tenggat lewat (room buka / batas hadir), minta server memproses tanpa menunggu cron
  useEffect(() => {
    if (!phase || now === null) return;
    const due =
      phase.kind === "before_open" && now >= phase.opensAt
        ? `open:${phase.opensAt}`
        : phase.kind === "open" && f.status === "scheduled"
          ? `open:${f.opens_at}`
          : phase.kind === "open" && now >= phase.deadline
            ? `deadline:${phase.deadline}`
            : null;
    if (!due || touched.current.has(due)) return;
    touched.current.add(due);
    void supabase.rpc("touch_league", { p_league_id: league.id }).then(() => refetch());
  }, [f.opens_at, f.status, league.id, now, phase, refetch, supabase]);

  async function checkIn() {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc("league_checkin", { p_fixture_id: f.id });
    setBusy(false);
    if (e) setError(friendlyError(e.message));
    else if (typeof data === "string") router.replace(`/game/${data}`);
    void refetch();
  }

  const origin = useOrigin();
  const roomUrl = origin ? `${origin}/match/${f.id}` : "";
  async function copy() {
    await navigator.clipboard.writeText(roomUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  const name = (id: string) => players[id]?.display_name ?? "Pemain";
  const resultText =
    f.status === "annulled"
      ? "Dibatalkan (pemain mundur)."
      : f.status === "forfeit"
        ? f.result === "0-0"
          ? "WO ganda — kedua pemain tidak hadir (0–0)."
          : `Menang WO: ${name(f.result === "1-0" ? f.white_id : f.black_id)}.`
        : f.result === "1/2-1/2"
          ? "Remis."
          : f.result
            ? `Menang: ${name(f.result === "1-0" ? f.white_id : f.black_id)}.`
            : "";

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-3 py-5 sm:px-4 sm:py-8">
      <Link href={`/league/${league.id}`} className="text-sm text-muted hover:text-text">
        ← {league.name}
      </Link>
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3 text-center">
          <div className="text-xs uppercase tracking-wider text-gold">Room liga · Ronde {f.round}</div>
          <div className="mt-0.5 text-sm text-muted">
            {timeControlLabel(league.base_ms, league.inc_ms)}
            {f.scheduled_at && ` · mulai ${formatDateTime(f.scheduled_at)}`}
          </div>
        </header>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-6 sm:px-6">
          <PlayerCard name={name(f.white_id)} color="w" me={f.white_id === me} checkedIn={Boolean(f.white_checkin_at)} />
          <span className="text-sm font-semibold text-muted">vs</span>
          <PlayerCard name={name(f.black_id)} color="b" me={f.black_id === me} checkedIn={Boolean(f.black_checkin_at)} />
        </div>

        <div className="border-t border-line px-4 py-5 text-center">
          {phase === null && <div className="h-16" />}
          {phase?.kind === "waiting_previous" && (
            <p className="text-muted">
              {f.chain_after
                ? `Room dibuka otomatis ${league.session_break_min} menit setelah kedua pemain selesai dengan game sebelumnya malam ini.`
                : "Ronde ini dibuka otomatis setelah semua game ronde sebelumnya selesai."}
            </p>
          )}
          {phase?.kind === "before_open" && (
            <>
              <div className="text-sm text-muted">Room dibuka dalam</div>
              <div className="font-mono text-4xl font-semibold tabular">{formatCountdown(phase.opensAt - now!)}</div>
              <div className="mt-1 text-xs text-muted">pukul {formatTime(new Date(phase.opensAt).toISOString())}</div>
            </>
          )}
          {phase?.kind === "open" && (
            <>
              <div className="text-sm text-muted">{now! < phase.startsAt ? "Jadwal mulai dalam" : "Batas hadir dalam"}</div>
              <div className={`font-mono text-4xl font-semibold tabular ${now! >= phase.startsAt ? "text-danger" : ""}`}>
                {formatCountdown((now! < phase.startsAt ? phase.startsAt : phase.deadline) - now!)}
              </div>
              <p className="mt-1 text-xs text-muted">
                Game dimulai begitu kedua pemain hadir. Lewat {formatTime(new Date(phase.deadline).toISOString())}, yang belum hadir kalah WO.
              </p>
              {myColor &&
                (iCheckedIn ? (
                  <p className="mt-4 rounded-xl bg-ok/15 px-4 py-3 font-medium text-ok">✓ Anda hadir — menunggu lawan…</p>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={checkIn}
                    className="mt-4 w-full rounded-xl bg-gold px-5 py-4 text-lg font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-60"
                  >
                    {busy ? "Memproses…" : "Saya hadir — siap main"}
                  </button>
                ))}
            </>
          )}
          {phase?.kind === "playing" && <p className="text-muted">Game sedang berlangsung… membuka papan.</p>}
          {phase?.kind === "finished" && (
            <>
              <div className="text-xs uppercase tracking-wider text-muted">Pertandingan selesai</div>
              <div className="mt-1 text-lg font-semibold">{resultText}</div>
              {f.game_id && (
                <Link href={`/game/${f.game_id}`} className="mt-3 inline-block text-gold hover:underline">
                  Lihat game →
                </Link>
              )}
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        </div>

        {myColor && phase?.kind !== "finished" && (
          <div className="flex gap-2 border-t border-line p-3 text-sm">
            <button type="button" onClick={copy} className="flex-1 rounded-lg border border-line px-3 py-2.5">
              {copied ? "✓ Tersalin" : "Salin tautan room"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Room liga "${league.name}" ronde ${f.round}: ${roomUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-center"
            >
              Kirim ke lawan (WA)
            </a>
          </div>
        )}
      </section>
      {myColor && phase?.kind !== "finished" && <PushPrompt />}
      <p className="px-1 text-xs text-muted">
        Aturan liga: tanpa undo, tanpa batal. Setelah game dimulai, tiap pemain wajib melangkah pertama dalam 2 menit atau kalah.
      </p>
    </div>
  );
}

function PlayerCard({ name, color, me, checkedIn }: { name: string; color: "w" | "b"; me: boolean; checkedIn: boolean }) {
  return (
    <div className={`rounded-xl border p-3 text-center ${me ? "border-gold/60 bg-gold/5" : "border-line"}`}>
      <div
        className={`mx-auto grid size-11 place-items-center rounded-lg border border-line text-2xl ${color === "w" ? "bg-[#ebe7e0] text-[#0f1115]" : "bg-[#0f1115] text-[#ebe7e0]"}`}
        aria-hidden
      >
        {color === "w" ? "♔" : "♚"}
      </div>
      <div className="mt-2 truncate text-sm font-medium">
        {name}
        {me && <span className="text-gold"> (Anda)</span>}
      </div>
      <div className={`mt-1 text-xs ${checkedIn ? "text-ok" : "text-muted"}`}>{checkedIn ? "✓ Hadir" : "Belum hadir"}</div>
    </div>
  );
}
