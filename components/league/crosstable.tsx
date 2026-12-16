import type { PlayerInfo } from "@/lib/online";
import { formatPoints, type StandingRow } from "@/lib/league/standings";
import type { FixtureRow } from "@/lib/league/types";
import { Avatar, sideScore } from "./league-ui";

interface Props {
  rows: StandingRow[];
  fixtures: FixtureRow[];
  players: Record<string, PlayerInfo>;
  me: string;
  onPickRound: (round: number) => void;
}

/**
 * Tabel silang: baris = pemain (urut klasemen), kolom = lawan.
 * Tiap sel berisi satu entri per pertemuan: hasil dari sudut pemain baris, atau nomor ronde bila belum main.
 * Titik putih/hitam = warna pemain baris pada pertemuan itu. Klik → buka ronde di tab Jadwal.
 */
export function Crosstable({ rows, fixtures, players, me, onPickRound }: Props) {
  const ids = rows.map((r) => r.playerId);
  if (ids.length === 0 || fixtures.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-muted">Tabel silang muncul setelah jadwal dibuat.</p>;
  }
  const meetings = (a: string, b: string) =>
    fixtures
      .filter((f) => (f.white_id === a && f.black_id === b) || (f.white_id === b && f.black_id === a))
      .sort((x, y) => x.round - y.round);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-sm tabular">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-muted">Pemain</th>
              {ids.map((id, j) => (
                <th key={id} title={players[id]?.display_name} className="px-1 py-2">
                  <div className="flex flex-col items-center gap-1">
                    <Avatar player={players[id]} size="sm" />
                    <span className={`text-[11px] ${id === me ? "text-gold" : "text-muted"}`}>{j + 1}</span>
                  </div>
                </th>
              ))}
              <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-muted">Poin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const mineRow = r.playerId === me;
              return (
                <tr key={r.playerId} className="group">
                  <th
                    className={`sticky left-0 z-10 border-t border-line/60 px-3 py-1.5 text-left font-normal ${mineRow ? "bg-[#221f1a]" : "bg-surface"} group-hover:bg-surface-2`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-4 text-right text-[11px] text-muted">{i + 1}</span>
                      <span className={`max-w-36 truncate ${mineRow ? "font-medium text-gold" : ""}`}>{players[r.playerId]?.display_name ?? "Pemain"}</span>
                    </div>
                  </th>
                  {ids.map((col) => {
                    if (col === r.playerId) {
                      return (
                        <td key={col} className="border-t border-line/60 p-1">
                          <div className="mx-auto size-11 rounded-lg bg-[repeating-linear-gradient(45deg,var(--surface-2),var(--surface-2)_4px,transparent_4px,transparent_8px)]" />
                        </td>
                      );
                    }
                    const ms = meetings(r.playerId, col);
                    const highlight = mineRow || col === me;
                    return (
                      <td key={col} className={`border-t border-line/60 p-1 ${highlight ? "bg-gold/[0.04]" : ""}`}>
                        <div className="mx-auto flex h-11 min-w-11 flex-col justify-center gap-0.5 rounded-lg bg-surface-2/50 px-1">
                          {ms.map((f) => {
                            const side = f.white_id === r.playerId ? "w" : "b";
                            const s = sideScore(f, side);
                            const tone = s === "1" ? "text-ok" : s === "½" ? "text-text" : s === "0" ? "text-danger/90" : "text-muted/70";
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => onPickRound(f.round)}
                                title={`Ronde ${f.round} · ${players[r.playerId]?.display_name ?? ""} ${side === "w" ? "putih" : "hitam"}`}
                                className={`flex items-center justify-center gap-1 rounded px-1 text-xs leading-4 hover:bg-surface ${tone}`}
                              >
                                <span className={`size-1.5 rounded-full ${side === "w" ? "bg-[#f2eee6]" : "bg-black ring-1 ring-muted/60"}`} />
                                <span className={s ? "font-semibold" : ""}>{s ?? `R${f.round}`}</span>
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                  <td className="border-t border-line/60 px-3 text-center font-display text-base font-semibold">{formatPoints(r.points)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line/60 px-4 py-3 text-xs text-muted">
        Baris = pemain, kolom = lawan. <span className="text-ok">1</span> menang · ½ remis · <span className="text-danger">0</span> kalah · <span className="text-muted/70">R7</span> = belum main, dijadwalkan ronde 7. Titik = warna pemain baris. Klik untuk membuka rondenya.
      </p>
    </div>
  );
}
