"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlayerInfo } from "@/lib/online";
import { FIXTURE_STATUS_LABEL, type FixtureRow, type LeagueRow } from "@/lib/league/types";
import { estimatedGameMs, formatDateTime, formatTime, isoToWibInput, nightOf, nightStartIso, wibInputToIso } from "@/lib/league/time";
import { Avatar, currentRound, isFinished, sideScore } from "./league-ui";

interface Props {
  league: LeagueRow;
  fixtures: FixtureRow[];
  /** Peserta yang ikut jadwal (untuk menampilkan siapa yang istirahat/bye). */
  scheduledPlayers: string[];
  players: Record<string, PlayerInfo>;
  me: string;
  canManage: boolean;
  busy: boolean;
  /** Mengembalikan alasan bila ditolak, null bila tersimpan. */
  onReschedule: (fixtureId: string, iso: string) => Promise<string | null>;
  /** Ronde yang dibuka dari luar (mis. klik sel tabel silang). */
  focusRound?: number | null;
}

/** Jadwal: pilih ronde lewat chip (default ronde berjalan), atau tampilkan semua pertandingan saya. */
export function ScheduleList({ league, fixtures, scheduledPlayers, players, me, canManage, busy, onReschedule, focusRound }: Props) {
  const rounds = useMemo(() => {
    const m = new Map<number, FixtureRow[]>();
    for (const f of fixtures) m.set(f.round, [...(m.get(f.round) ?? []), f]);
    return m;
  }, [fixtures]);
  const live = currentRound(fixtures);
  const amPlaying = scheduledPlayers.includes(me);
  const [mode, setMode] = useState<"round" | "mine">("round");
  // Komponen dipasang ulang tiap tab Jadwal dibuka, jadi focusRound cukup jadi nilai awal.
  const [picked, setPicked] = useState<number | null>(focusRound ?? null);
  const round = picked ?? live ?? 1;
  const chipRefs = useRef(new Map<number, HTMLButtonElement>());

  useEffect(() => {
    chipRefs.current.get(round)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [round, mode]);

  const name = (id: string) => players[id]?.display_name ?? "Pemain";
  if (rounds.size === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <div className="text-3xl">🗓️</div>
        <p className="mt-2 font-medium">Jadwal belum dibuat</p>
        <p className="text-sm text-muted">Pengelola mengacak jadwal setelah pendaftaran ditutup.</p>
      </div>
    );
  }

  const list = mode === "mine" ? fixtures.filter((f) => f.white_id === me || f.black_id === me) : (rounds.get(round) ?? []);
  const roundList = rounds.get(round) ?? [];
  const times = [...new Set(roundList.map((f) => f.scheduled_at).filter(Boolean))] as string[];
  const chained = roundList.some((f) => !f.scheduled_at && f.chain_after);
  const playing = new Set(roundList.flatMap((f) => [f.white_id, f.black_id]));
  const bye = scheduledPlayers.filter((id) => !playing.has(id));

  // Beberapa ronde per malam: ronde dikelompokkan per malam; ronde ke-2 dst. dirangkai per pemain.
  const perNight = league.schedule_mode === "dated" ? Math.max(1, league.rounds_per_night) : 1;
  const night = perNight > 1 ? nightOf(round, perNight) : null;
  const nightStart = night !== null ? nightStartIso(league.first_round_at, league.round_interval_days ?? 1, night, league.off_dates) : null;
  const nightDay = nightStart ? isoToWibInput(nightStart).slice(0, 10) : null;
  const showTimes = mode === "mine" || times.length > 1 || (times.length > 0 && chained);
  const roundLabel =
    times.length === 0
      ? chained
        ? `Setelah game sebelumnya selesai, +${league.session_break_min} mnt`
        : league.schedule_mode === "session"
          ? "Dibuka setelah ronde sebelumnya selesai"
          : "Belum berjadwal"
      : times.length > 1 || chained
        ? "Jam berbeda per pertandingan"
        : nightDay && isoToWibInput(times[0]).slice(0, 10) === nightDay
          ? formatTime(times[0])
          : formatDateTime(times[0]);

  return (
    <div>
      {/* Pilih ronde */}
      <div className="flex items-center gap-2 border-b border-line px-3 py-3 sm:px-4">
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {[...rounds.entries()].map(([r, fs]) => {
            const done = fs.every(isFinished);
            const active = mode === "round" && r === round;
            const newNight = perNight > 1 && r > 1 && (r - 1) % perNight === 0;
            return (
              <span key={r} className="flex shrink-0 items-center gap-1.5">
              {newNight && <span aria-hidden className="mx-0.5 h-6 w-px bg-line" />}
              <button
                ref={(el) => {
                  if (el) chipRefs.current.set(r, el);
                }}
                type="button"
                onClick={() => {
                  setPicked(r);
                  setMode("round");
                }}
                className={`relative grid h-9 min-w-9 shrink-0 place-items-center rounded-lg px-2 text-sm font-semibold tabular transition ${
                  active
                    ? "bg-gold text-on-accent"
                    : r === live
                      ? "border border-gold/60 text-gold"
                      : done
                        ? "bg-surface-2 text-muted"
                        : "border border-line text-text hover:border-muted"
                }`}
                aria-label={`Ronde ${r}${done ? " (selesai)" : ""}`}
              >
                {r}
                {done && !active && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-ok" />}
              </button>
              </span>
            );
          })}
        </div>
        {amPlaying && (
          <button
            type="button"
            onClick={() => setMode((m) => (m === "mine" ? "round" : "mine"))}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition ${mode === "mine" ? "bg-gold text-on-accent" : "border border-line text-muted hover:text-text"}`}
          >
            Punya saya
          </button>
        )}
      </div>

      {/* Kepala ronde */}
      <div className="px-4 pb-2 pt-4">
        {mode === "round" && night !== null && nightStart && (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
            Malam {night + 1} · {formatDateTime(nightStart)} · ronde {night * perNight + 1}–{Math.min((night + 1) * perNight, rounds.size)}
          </div>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-display text-xl font-semibold">
            {mode === "mine" ? "Semua pertandingan saya" : `Ronde ${round}`}
            {mode === "round" && round === live && <span className="ml-2 align-middle text-xs font-sans font-medium text-gold">● berjalan</span>}
          </h3>
          {mode === "round" && <span className="text-sm text-muted">{roundLabel}</span>}
        </div>
      </div>

      <ul className="space-y-2 px-3 pb-4 sm:px-4">
        {list.map((f) => (
          <MatchCard
            key={f.id}
            f={f}
            players={players}
            me={me}
            showRound={mode === "mine"}
            showTime={showTimes}
            nightDay={mode === "mine" ? null : nightDay}
            canReschedule={
              canManage && (league.status === "active" || league.status === "pairing") && (f.status === "scheduled" || f.status === "open") && !f.game_id
            }
            busy={busy}
            slotHint={`${Math.ceil(estimatedGameMs(league.base_ms, league.inc_ms) / 60_000)} menit + jeda ${league.session_break_min} menit`}
            onReschedule={onReschedule}
          />
        ))}
      </ul>
      {mode === "round" && bye.length > 0 && <p className="px-4 pb-4 text-xs text-muted">Istirahat (bye): {bye.map(name).join(", ")}</p>}
    </div>
  );
}

function MatchCard({
  f,
  players,
  me,
  showRound,
  showTime,
  nightDay,
  canReschedule,
  busy,
  slotHint,
  onReschedule,
}: {
  f: FixtureRow;
  players: Record<string, PlayerInfo>;
  me: string;
  showRound: boolean;
  showTime: boolean;
  /** Tanggal (WIB, YYYY-MM-DD) malam ronde ini; jam di hari yang sama cukup ditulis jamnya. */
  nightDay: string | null;
  canReschedule: boolean;
  busy: boolean;
  /** Waktu yang disediakan untuk satu game, mis. "27 menit + jeda 3 menit". */
  slotHint: string;
  onReschedule: (fixtureId: string, iso: string) => Promise<string | null>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(() => (f.scheduled_at ?? f.chain_after ? isoToWibInput((f.scheduled_at ?? f.chain_after)!) : ""));
  const [problem, setProblem] = useState<string | null>(null);
  const finished = isFinished(f);
  const mine = f.white_id === me || f.black_id === me;
  const w = sideScore(f, "w");
  const b = sideScore(f, "b");
  const href = f.game_id ? `/game/${f.game_id}` : !finished ? `/match/${f.id}` : null;

  const status =
    f.status === "forfeit" && f.result === "0-0" ? "WO ganda" : FIXTURE_STATUS_LABEL[f.status];
  const statusTone =
    f.status === "open" ? "bg-gold text-on-accent" : f.status === "playing" ? "bg-ok/20 text-ok" : f.status === "forfeit" ? "bg-danger/15 text-danger" : "bg-surface text-muted";

  return (
    <li className={`group rounded-xl border transition ${mine ? "border-gold/40 bg-gradient-to-r from-gold/[0.08] to-transparent" : "border-line bg-surface-2/40 hover:border-line hover:bg-surface-2/70"}`}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-4">
        <Side player={players[f.white_id]} color="w" won={f.result === "1-0"} me={f.white_id === me} />
        <div className="flex min-w-16 flex-col items-center">
          {w !== null ? (
            <span className="font-display text-lg font-semibold tabular">
              {w}<span className="px-1 text-muted">–</span>{b}
            </span>
          ) : (
            <span className="text-xs font-semibold uppercase tracking-widest text-muted">vs</span>
          )}
          <span className={`mt-0.5 rounded-full px-2 py-px text-[10px] font-medium ${statusTone}`}>{status}</span>
        </div>
        <Side player={players[f.black_id]} color="b" won={f.result === "0-1"} me={f.black_id === me} align="right" />
      </div>
      {(showRound || showTime || href || canReschedule || f.chain_after) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/50 px-3 py-1.5 text-xs text-muted sm:px-4">
          {showRound && <span className="font-medium text-text">Ronde {f.round}</span>}
          {showTime && f.scheduled_at && (
            <span>
              {showRound || (nightDay && isoToWibInput(f.scheduled_at).slice(0, 10) !== nightDay)
                ? formatDateTime(f.scheduled_at)
                : formatTime(f.scheduled_at)}
            </span>
          )}
          {showTime && !f.scheduled_at && f.chain_after && <span>⛓ menunggu game sebelumnya selesai</span>}
          {canReschedule && !editing && (
            <button type="button" onClick={() => setEditing(true)} className="hover:text-text">
              ⏲ Jadwal ulang
            </button>
          )}
          {href && (
            <Link href={href} className={`ml-auto py-0.5 font-medium hover:underline ${mine && !finished ? "text-gold" : "text-muted hover:text-text"}`}>
              {f.game_id ? (f.status === "playing" ? "Tonton →" : "Lihat game →") : mine ? "Masuk room →" : "Room →"}
            </Link>
          )}
        </div>
      )}
      {editing && (
        <form
          className="flex flex-wrap items-center gap-2 border-t border-line/50 px-3 py-2 sm:px-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const iso = wibInputToIso(value);
            if (!iso) return;
            const reason = await onReschedule(f.id, iso);
            setProblem(reason);
            if (reason === null) setEditing(false);
          }}
        >
          <label className="flex w-full items-center gap-2 py-1 text-xs">
            <input type="checkbox" required className="size-4 shrink-0 accent-[var(--color-gold)]" />
            Kedua pemain sudah sepakat dengan jam baru
          </label>
          <input
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
            className="w-full min-w-0 rounded-lg border border-line bg-ink px-2 py-2 text-base sm:w-auto sm:flex-1 sm:py-1 sm:text-xs"
          />
          <button disabled={busy} className="rounded-lg bg-gold px-3 py-2 text-xs font-medium text-on-accent sm:py-1">
            Simpan (WIB)
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setProblem(null);
            }}
            className="px-2 py-2 text-xs text-muted sm:py-1"
          >
            Batal
          </button>
          {problem ? (
            <p role="alert" className="w-full text-xs text-danger">{problem}</p>
          ) : (
            <p className="w-full text-xs text-muted">Bentrok diperiksa saat disimpan. Satu game dihitung {slotHint}.</p>
          )}
        </form>
      )}
    </li>
  );
}

function Side({ player, color, won, me, align = "left" }: { player: PlayerInfo | undefined; color: "w" | "b"; won: boolean; me: boolean; align?: "left" | "right" }) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <div className="relative">
        <Avatar player={player} />
        <span
          aria-label={color === "w" ? "Putih" : "Hitam"}
          className={`absolute -bottom-0.5 ${align === "right" ? "-left-0.5" : "-right-0.5"} size-3 rounded-full border-2 border-surface ${color === "w" ? "bg-[#f2eee6]" : "bg-black"}`}
        />
      </div>
      <div className="min-w-0">
        <div className={`truncate text-sm ${won ? "font-semibold text-text" : "text-text/90"} ${me ? "text-gold" : ""}`}>{player?.display_name ?? "Pemain"}</div>
        <div className="truncate text-[11px] text-muted">{color === "w" ? "Putih" : "Hitam"}</div>
      </div>
    </div>
  );
}
