import type { FixtureResult, FixtureStatus } from "./types";

export interface StandingFixture {
  white_id: string;
  black_id: string;
  status: FixtureStatus;
  result: FixtureResult | null;
}

export interface StandingPlayer {
  id: string;
  withdrawn?: boolean;
}

export interface StandingRow {
  playerId: string;
  rank: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** Termasuk dari WO. */
  points: number;
  /** Sonneborn-Berger: Σ poin lawan yang dikalahkan + ½ Σ poin lawan yang diremis. */
  sb: number;
  /** Poin dari pertemuan langsung di antara pemain yang masih seri (0 bila tak ada seri). */
  h2h: number;
  withdrawn: boolean;
}

/** Skor (putih, hitam) dari hasil fixture. WO ganda 0-0 = keduanya kalah. */
function scores(result: FixtureResult): [number, number] {
  switch (result) {
    case "1-0":
      return [1, 0];
    case "0-1":
      return [0, 1];
    case "1/2-1/2":
      return [0.5, 0.5];
    case "0-0":
      return [0, 0];
  }
}

const counted = (f: StandingFixture): f is StandingFixture & { result: FixtureResult } =>
  (f.status === "done" || f.status === "forfeit") && f.result !== null;

/**
 * Klasemen liga: urut poin → Sonneborn-Berger → pertemuan langsung (di antara yang
 * masih seri) → jumlah menang. Fixture `annulled` (pemain mundur < 50%) tidak dihitung.
 * Pemain dengan nilai sama di semua kriteria berbagi peringkat.
 */
export function computeStandings(players: StandingPlayer[], fixtures: StandingFixture[]): StandingRow[] {
  const games = fixtures.filter(counted);
  const rows = new Map<string, StandingRow>(
    players.map((p) => [
      p.id,
      { playerId: p.id, rank: 0, played: 0, wins: 0, draws: 0, losses: 0, points: 0, sb: 0, h2h: 0, withdrawn: Boolean(p.withdrawn) },
    ]),
  );

  for (const f of games) {
    const [ws, bs] = scores(f.result);
    for (const [id, s] of [[f.white_id, ws], [f.black_id, bs]] as const) {
      const r = rows.get(id);
      if (!r) continue;
      r.played += 1;
      r.points += s;
      if (s === 1) r.wins += 1;
      else if (s === 0.5) r.draws += 1;
      else r.losses += 1;
    }
  }

  for (const f of games) {
    if (f.result === "0-0") continue;
    const [ws, bs] = scores(f.result);
    const w = rows.get(f.white_id);
    const b = rows.get(f.black_id);
    if (w && b) {
      w.sb += ws * b.points;
      b.sb += bs * w.points;
    }
  }

  const list = [...rows.values()];
  const key = (r: StandingRow) => `${r.points}|${r.sb}`;

  // Pertemuan langsung di dalam kelompok yang poin & SB-nya sama
  const groups = new Map<string, StandingRow[]>();
  for (const r of list) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const ids = new Set(group.map((r) => r.playerId));
    for (const f of games) {
      if (!ids.has(f.white_id) || !ids.has(f.black_id) || f.result === "0-0") continue;
      const [ws, bs] = scores(f.result);
      rows.get(f.white_id)!.h2h += ws;
      rows.get(f.black_id)!.h2h += bs;
    }
  }

  const cmp = (a: StandingRow, b: StandingRow) =>
    b.points - a.points || b.sb - a.sb || b.h2h - a.h2h || b.wins - a.wins;
  list.sort((a, b) => cmp(a, b) || Number(a.withdrawn) - Number(b.withdrawn));

  list.forEach((r, i) => {
    r.rank = i > 0 && cmp(list[i - 1], r) === 0 ? list[i - 1].rank : i + 1;
  });
  return list;
}

/** Tampilkan angka poin gaya catur: 2½, ½, 3. */
export function formatPoints(p: number): string {
  const whole = Math.floor(p);
  const half = p - whole >= 0.5;
  if (!half) return String(whole);
  return whole === 0 ? "½" : `${whole}½`;
}
