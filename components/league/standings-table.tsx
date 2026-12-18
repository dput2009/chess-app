import type { PlayerInfo } from "@/lib/online";
import { formatPoints, type StandingRow } from "@/lib/league/standings";
import type { FixtureRow } from "@/lib/league/types";
import { Avatar, FormDots, formOf } from "./league-ui";

interface Props {
  rows: StandingRow[];
  players: Record<string, PlayerInfo>;
  fixtures: FixtureRow[];
  me: string;
}

const MEDAL = ["text-[#f0bd62]", "text-[#c9ced6]", "text-[#d08a5a]"];

/** Klasemen: peringkat · pemain (+ form) · M · Mn-S-K · Poin · SB. */
export function StandingsTable({ rows, players, fixtures, me }: Props) {
  if (rows.length === 0) return <p className="px-4 py-10 text-center text-sm text-muted">Belum ada peserta.</p>;
  const started = rows.some((r) => r.played > 0);
  const maxPts = Math.max(1, ...rows.map((r) => r.points));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
            <th className="w-12 px-3 py-3 text-center">#</th>
            <th className="w-full min-w-44 px-2 py-3">Pemain</th>
            <th className="hidden w-px whitespace-nowrap px-3 py-3 md:table-cell">Form</th>
            <th className="w-px px-3 py-3 text-center" title="Jumlah pertandingan">M</th>
            <th className="hidden w-px whitespace-nowrap px-3 py-3 text-center sm:table-cell" title="Menang · Seri · Kalah">M · S · K</th>
            <th className="w-px px-3 py-3"><span className="inline-block sm:w-32">Poin</span></th>
            <th className="px-3 py-3 text-center" title="Sonneborn-Berger">SB</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const p = players[r.playerId];
            const mine = r.playerId === me;
            const podium = started && r.rank <= 3 && r.played > 0;
            return (
              <tr key={r.playerId} className={`border-t border-line/60 transition hover:bg-surface-2/40 ${mine ? "bg-gold/[0.07]" : ""}`}>
                <td className="px-3 py-3 text-center">
                  <span className={`font-display text-base font-semibold ${podium ? MEDAL[r.rank - 1] : "text-muted"}`}>{r.rank}</span>
                </td>
                <td className="max-w-0 px-2 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar player={p} />
                    <div className="min-w-0">
                      <div className={`truncate font-medium ${r.withdrawn ? "text-muted line-through" : ""}`}>
                        {p?.display_name ?? "Pemain"}
                        {mine && <span className="ml-1.5 rounded bg-gold/15 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-gold">Anda</span>}
                      </div>
                      <div className="truncate text-xs text-muted">{r.withdrawn ? <span className="text-danger">mundur</span> : `@${p?.username ?? "…"}`}</div>
                    </div>
                  </div>
                </td>
                <td className="hidden px-3 py-3 md:table-cell">
                  <FormDots form={formOf(r.playerId, fixtures)} />
                </td>
                <td className="px-2 py-3 text-center text-muted">{r.played}</td>
                <td className="hidden whitespace-nowrap px-3 py-3 text-center text-muted sm:table-cell">
                  <span className="text-ok">{r.wins}</span> · {r.draws} · <span className="text-danger/90">{r.losses}</span>
                </td>
                <td className="px-2 py-3">
                  <div className="flex items-center gap-2">
                    <span className="w-8 text-right font-display text-lg font-semibold">{formatPoints(r.points)}</span>
                    <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2 sm:block">
                      <span className="block h-full rounded-full bg-gold/70" style={{ width: `${(r.points / maxPts) * 100}%` }} />
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 text-center text-muted">{r.sb % 1 === 0 ? r.sb : r.sb.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line/60 px-4 py-3 text-xs text-muted">
        Menang 1 · remis ½ · kalah 0 (WO dihitung). Tiebreak: Sonneborn-Berger → pertemuan langsung → jumlah menang.
        <br />
        Remis kesepakatan mulai langkah ke-30. Posisi berulang 3× dan aturan 50 langkah = remis otomatis.
      </p>
    </div>
  );
}
