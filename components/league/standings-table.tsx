import type { PlayerInfo } from "@/lib/online";
import { formatPoints, type StandingRow } from "@/lib/league/standings";

interface Props {
  rows: StandingRow[];
  players: Record<string, PlayerInfo>;
  me: string;
}

/** Klasemen: # · Pemain · M · Mn · S · K · Poin · SB. Kolom M/S/K disembunyikan di HP. */
export function StandingsTable({ rows, players, me }: Props) {
  if (rows.length === 0) return <p className="px-4 py-6 text-center text-sm text-muted">Belum ada peserta.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <th className="w-10 px-3 py-2 text-center">#</th>
            <th className="px-2 py-2">Pemain</th>
            <th className="px-2 py-2 text-center" title="Jumlah pertandingan">M</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Menang">Mn</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Seri">S</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Kalah">K</th>
            <th className="px-2 py-2 text-center">Poin</th>
            <th className="px-3 py-2 text-center" title="Sonneborn-Berger">SB</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const p = players[r.playerId];
            return (
              <tr key={r.playerId} className={`border-b border-line/60 last:border-0 ${r.playerId === me ? "bg-gold/10" : ""}`}>
                <td className={`px-3 py-2.5 text-center font-semibold ${r.rank <= 3 && r.played > 0 ? "text-gold" : "text-muted"}`}>{r.rank}</td>
                <td className="max-w-0 px-2 py-2.5">
                  <div className={`truncate font-medium ${r.withdrawn ? "text-muted line-through" : ""}`}>
                    {p?.display_name ?? "Pemain"}
                    {r.playerId === me && <span className="ml-1 text-xs font-normal text-gold">(Anda)</span>}
                  </div>
                  {r.withdrawn && <div className="text-xs text-danger">mundur</div>}
                </td>
                <td className="px-2 py-2.5 text-center">{r.played}</td>
                <td className="hidden px-2 py-2.5 text-center sm:table-cell">{r.wins}</td>
                <td className="hidden px-2 py-2.5 text-center sm:table-cell">{r.draws}</td>
                <td className="hidden px-2 py-2.5 text-center sm:table-cell">{r.losses}</td>
                <td className="px-2 py-2.5 text-center text-base font-semibold">{formatPoints(r.points)}</td>
                <td className="px-3 py-2.5 text-center text-muted">{r.sb % 1 === 0 ? r.sb : r.sb.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-3 py-2 text-xs text-muted">
        Menang 1 · remis ½ · kalah 0 (WO dihitung). Tiebreak: Sonneborn-Berger → pertemuan langsung → jumlah menang.
      </p>
    </div>
  );
}
