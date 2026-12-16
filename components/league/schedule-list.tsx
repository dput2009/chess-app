"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlayerInfo } from "@/lib/online";
import { FIXTURE_STATUS_LABEL, type FixtureRow, type LeagueRow } from "@/lib/league/types";
import { formatDateTime, formatTime, isoToWibInput, nightOf, nightStartIso, wibInputToIso } from "@/lib/league/time";

interface Props {
  league: LeagueRow;
  fixtures: FixtureRow[];
  /** Peserta yang ikut jadwal (untuk menampilkan siapa yang istirahat/bye). */
  scheduledPlayers: string[];
  players: Record<string, PlayerInfo>;
  me: string;
  canManage: boolean;
  busy: boolean;
  onReschedule: (fixtureId: string, iso: string) => void;
}

/** Jadwal per malam & ronde. Fixture milik saya disorot dan punya tombol ke room. */
export function ScheduleList({ league, fixtures, scheduledPlayers, players, me, canManage, busy, onReschedule }: Props) {
  const rounds = new Map<number, FixtureRow[]>();
  for (const f of fixtures) rounds.set(f.round, [...(rounds.get(f.round) ?? []), f]);
  const name = (id: string) => players[id]?.display_name ?? "Pemain";

  if (rounds.size === 0) return <p className="px-4 py-6 text-center text-sm text-muted">Jadwal belum dibuat.</p>;

  const perNight = league.schedule_mode === "dated" ? Math.max(1, league.rounds_per_night) : 1;
  const nights = new Map<number, [number, FixtureRow[]][]>();
  for (const entry of rounds.entries()) {
    const n = perNight > 1 ? nightOf(entry[0], perNight) : entry[0];
    nights.set(n, [...(nights.get(n) ?? []), entry]);
  }

  const roundBlock = ([round, list]: [number, FixtureRow[]], nightDay: string | null) => {
    const playing = new Set(list.flatMap((f) => [f.white_id, f.black_id]));
    const bye = scheduledPlayers.filter((id) => !playing.has(id));
    const times = [...new Set(list.map((f) => f.scheduled_at).filter(Boolean))] as string[];
    const chained = list.some((f) => !f.scheduled_at && f.chain_after);
    const done = list.every((f) => ["done", "forfeit", "annulled"].includes(f.status));
    const showTime = times.length > 1 || (times.length > 0 && chained);
    const label =
      times.length === 0
        ? chained
          ? `Setelah game sebelumnya selesai, +${league.session_break_min} mnt`
          : league.schedule_mode === "session"
            ? "Dibuka setelah ronde sebelumnya selesai"
            : "Belum berjadwal"
        : showTime
          ? "Jam berbeda per pertandingan"
          : nightDay && isoToWibInput(times[0]).slice(0, 10) === nightDay
            ? formatTime(times[0])
            : formatDateTime(times[0]);
    return (
      <div key={round}>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold">
            Ronde {round}
            {done && <span className="ml-2 text-xs font-normal text-ok">✓ selesai</span>}
          </h3>
          <span className="text-xs text-muted">{label}</span>
        </div>
        <ul className="space-y-1.5">
          {list.map((f) => (
            <FixtureItem
              key={f.id}
              f={f}
              name={name}
              mine={f.white_id === me || f.black_id === me}
              showTime={showTime}
              nightDay={nightDay}
              canReschedule={
                canManage &&
                (league.status === "active" || league.status === "pairing") &&
                (f.status === "scheduled" || f.status === "open") &&
                !f.game_id
              }
              busy={busy}
              onReschedule={onReschedule}
            />
          ))}
        </ul>
        {bye.length > 0 && <p className="mt-1.5 text-xs text-muted">Istirahat (bye): {bye.map(name).join(", ")}</p>}
      </div>
    );
  };

  if (perNight === 1) {
    return (
      <ol className="divide-y divide-line">
        {[...rounds.entries()].map((entry) => (
          <li key={entry[0]} className="px-3 py-3 sm:px-4">
            {roundBlock(entry, null)}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="divide-y divide-line">
      {[...nights.entries()].map(([night, entries]) => {
        const start = nightStartIso(league.first_round_at, league.round_interval_days ?? 1, night);
        return (
          <li key={night} className="px-3 py-3 sm:px-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold">
              Malam {night + 1} · {formatDateTime(start)}
            </h3>
            <div className="space-y-4">{entries.map((e) => roundBlock(e, isoToWibInput(start).slice(0, 10)))}</div>
          </li>
        );
      })}
    </ol>
  );
}

function FixtureItem({
  f,
  name,
  mine,
  showTime,
  nightDay,
  canReschedule,
  busy,
  onReschedule,
}: {
  f: FixtureRow;
  name: (id: string) => string;
  mine: boolean;
  showTime: boolean;
  nightDay: string | null;
  canReschedule: boolean;
  busy: boolean;
  onReschedule: (fixtureId: string, iso: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(() => (f.scheduled_at ? isoToWibInput(f.scheduled_at) : ""));
  const finished = f.status === "done" || f.status === "forfeit" || f.status === "annulled";
  const score = (side: "w" | "b") => {
    if (!f.result || f.status === "annulled") return null;
    if (f.result === "1/2-1/2") return "½";
    if (f.result === "0-0") return "0";
    return (f.result === "1-0") === (side === "w") ? "1" : "0";
  };

  return (
    <li className={`rounded-xl border px-3 py-2 ${mine ? "border-gold/50 bg-gold/5" : "border-line bg-surface-2/50"}`}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted" aria-label="Putih">♔</span>
            <span className={`truncate ${f.result === "1-0" ? "font-semibold" : ""}`}>{name(f.white_id)}</span>
            {score("w") !== null && <span className="ml-auto pl-2 font-semibold tabular">{score("w")}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted" aria-label="Hitam">♚</span>
            <span className={`truncate ${f.result === "0-1" ? "font-semibold" : ""}`}>{name(f.black_id)}</span>
            {score("b") !== null && <span className="ml-auto pl-2 font-semibold tabular">{score("b")}</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
          <span
            className={`rounded-full px-2 py-0.5 ${
              f.status === "open" ? "bg-gold text-on-accent" : f.status === "playing" ? "bg-ok/20 text-ok" : finished ? "bg-surface text-muted" : "bg-surface text-muted"
            }`}
          >
            {f.status === "forfeit" && f.result === "0-0" ? "WO ganda" : FIXTURE_STATUS_LABEL[f.status]}
          </span>
          {showTime && f.scheduled_at && (
            <span className="text-muted">
              {nightDay && isoToWibInput(f.scheduled_at).slice(0, 10) !== nightDay ? formatDateTime(f.scheduled_at) : formatTime(f.scheduled_at)}
            </span>
          )}
          {showTime && !f.scheduled_at && f.chain_after && <span className="text-muted">menunggu game sebelumnya</span>}
          {f.game_id ? (
            <Link href={`/game/${f.game_id}`} className="py-1 text-gold hover:underline">
              {f.status === "playing" ? "Tonton" : "Lihat game"}
            </Link>
          ) : (
            !finished && (
              <Link href={`/match/${f.id}`} className={`py-1 hover:underline ${mine ? "font-semibold text-gold" : "text-muted"}`}>
                {mine ? "Masuk room →" : "Room"}
              </Link>
            )
          )}
        </div>
      </div>
      {canReschedule && (
        <div className="mt-1.5">
          {editing ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const iso = wibInputToIso(value);
                if (iso) onReschedule(f.id, iso);
                setEditing(false);
              }}
            >
              <input
                type="datetime-local"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
                className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-2 py-2 text-base sm:py-1 sm:text-xs"
              />
              <button disabled={busy} className="rounded-lg bg-gold px-3 py-2 text-xs font-medium text-on-accent sm:py-1">
                Simpan
              </button>
              <button type="button" onClick={() => setEditing(false)} className="px-2 py-2 text-xs text-muted sm:py-1">
                Batal
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="py-1 text-xs text-muted hover:text-text">
              ⏲ Jadwal ulang (WIB)
            </button>
          )}
        </div>
      )}
    </li>
  );
}
