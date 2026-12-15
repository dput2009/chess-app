/**
 * Akurasi permainan dari evaluasi engine. Fungsi murni (tanpa engine, tanpa DOM).
 *
 * Rumus mengikuti metode yang dipublikasikan Lichess (https://lichess.org/page/accuracy):
 *  - centipawn → peluang menang (kurva logistik), dibatasi ±1000 cp;
 *  - akurasi langkah dari turunnya peluang menang pemain yang melangkah;
 *  - akurasi game = rata-rata dari (rata-rata berbobot volatilitas posisi) dan (rata-rata harmonik).
 */

/** Evaluasi satu posisi, selalu dari sudut pandang PUTIH. Tepat satu dari cp/mate terisi. */
export interface Eval {
  cp: number | null;
  /** Mat dalam N langkah: positif = Putih yang memaksa mat. */
  mate: number | null;
  /** Langkah terbaik (UCI) dari posisi ini; null di posisi akhir. */
  best: string | null;
}

/** Nilai cp penanda posisi skakmat di papan (bukan sekadar "mat dalam N"). */
export const CHECKMATE_CP = 10_000;
const CP_CAP = 1000;

export type MoveClass = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

export const MOVE_CLASS: Record<MoveClass, { label: string; glyph: string }> = {
  best: { label: "Langkah terbaik", glyph: "" },
  good: { label: "Langkah baik", glyph: "" },
  inaccuracy: { label: "Kurang tepat", glyph: "?!" },
  mistake: { label: "Kesalahan", glyph: "?" },
  blunder: { label: "Blunder", glyph: "??" },
};

export interface MoveReview {
  ply: number;
  color: "w" | "b";
  /** Peluang menang pemain yang melangkah (0–100), sebelum dan sesudah langkahnya. */
  before: number;
  after: number;
  accuracy: number;
  cls: MoveClass;
}

export interface PlayerReview {
  /** 0–100; null bila pemain belum melangkah. */
  accuracy: number | null;
  /** Rata-rata kerugian centipawn per langkah. */
  acpl: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
}

export interface GameReview {
  /** Peluang menang Putih (0–100) per ply; wins[0] = posisi awal. */
  wins: number[];
  moves: MoveReview[];
  white: PlayerReview;
  black: PlayerReview;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Skor centipawn yang dibatasi; mat dihitung sebagai ±batas. */
function cappedCp(e: Eval): number {
  if (e.mate !== null) return e.mate > 0 ? CP_CAP : -CP_CAP;
  return clamp(e.cp ?? 0, -CP_CAP, CP_CAP);
}

/** Peluang menang Putih (0–100). */
export function winPercent(e: Eval): number {
  if (e.cp !== null && Math.abs(e.cp) >= CHECKMATE_CP) return e.cp > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cappedCp(e))) - 1);
}

/** Akurasi satu langkah (0–100) dari peluang menang pemain sebelum & sesudah melangkah. */
export function moveAccuracy(before: number, after: number): number {
  if (after >= before) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411;
  return clamp(raw + 1, 0, 100); // +1: toleransi ketidakpastian engine
}

/** Ambang turunnya peluang menang, dalam poin persen. */
export function classify(before: number, after: number, playedBest: boolean): MoveClass {
  if (playedBest) return "best";
  const drop = before - after;
  if (drop >= 15) return "blunder";
  if (drop >= 10) return "mistake";
  if (drop >= 5) return "inaccuracy";
  return "good";
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

/** Bobot per langkah: seberapa bergejolak posisi di sekitar langkah itu. */
function volatilityWeights(wins: number[]): number[] {
  const plies = wins.length - 1;
  const size = clamp(Math.floor(plies / 10), 2, 8);
  return Array.from({ length: plies }, (_, i) => {
    const start = Math.max(0, i - (size - 2));
    return clamp(stdDev(wins.slice(start, start + size)), 0.5, 12);
  });
}

/**
 * Nilai seluruh game.
 * @param evals evaluasi tiap posisi (panjang = jumlah langkah + 1)
 * @param uci   langkah yang dimainkan
 */
export function reviewGame(evals: Eval[], uci: string[]): GameReview {
  if (evals.length !== uci.length + 1) throw new Error("ANALYSIS_LENGTH_MISMATCH");
  const wins = evals.map(winPercent);
  const weights = volatilityWeights(wins);

  const moves = uci.map((played, i): MoveReview => {
    const color = i % 2 === 0 ? "w" : "b";
    const own = (w: number) => (color === "w" ? w : 100 - w);
    const before = own(wins[i]);
    const after = own(wins[i + 1]);
    return {
      ply: i + 1,
      color,
      before,
      after,
      accuracy: moveAccuracy(before, after),
      cls: classify(before, after, evals[i].best === played),
    };
  });

  const player = (color: "w" | "b"): PlayerReview => {
    const mine = moves.filter((m) => m.color === color);
    const count = (c: MoveClass) => mine.filter((m) => m.cls === c).length;
    const result: PlayerReview = {
      accuracy: null,
      acpl: 0,
      inaccuracy: count("inaccuracy"),
      mistake: count("mistake"),
      blunder: count("blunder"),
    };
    if (mine.length === 0) return result;

    const sign = color === "w" ? 1 : -1;
    const loss = mine.map((m) => Math.max(0, sign * (cappedCp(evals[m.ply - 1]) - cappedCp(evals[m.ply]))));
    result.acpl = Math.round(loss.reduce((a, b) => a + b, 0) / mine.length);

    const totalWeight = mine.reduce((a, m) => a + weights[m.ply - 1], 0);
    const weighted = mine.reduce((a, m) => a + m.accuracy * weights[m.ply - 1], 0) / totalWeight;
    const harmonic = mine.length / mine.reduce((a, m) => a + 1 / Math.max(1, m.accuracy), 0);
    result.accuracy = (weighted + harmonic) / 2;
    return result;
  };

  return { wins, moves, white: player("w"), black: player("b") };
}

/** "+1,3" · "−0,4" · "M5" (Putih mat dalam 5) · "−M3" · "#" (skakmat). */
export function formatEval(e: Eval): string {
  if (e.mate !== null) return `${e.mate < 0 ? "−" : ""}M${Math.abs(e.mate)}`;
  const cp = e.cp ?? 0;
  if (Math.abs(cp) >= CHECKMATE_CP) return "#";
  const pawns = (Math.abs(cp) / 100).toFixed(1).replace(".", ",");
  return pawns === "0,0" ? pawns : `${cp > 0 ? "+" : "−"}${pawns}`;
}

// --- Bentuk ringkas untuk disimpan: [cp, mate, best] per posisi ---------------------------------

export type PackedEval = [number | null, number | null, string | null];

export const packEvals = (evals: Eval[]): PackedEval[] => evals.map((e) => [e.cp, e.mate, e.best]);
export const unpackEvals = (packed: PackedEval[]): Eval[] => packed.map(([cp, mate, best]) => ({ cp, mate, best }));

/** Hasil dua analisis sama persis? (engine deterministik: kedalaman tetap, satu thread, hash kosong) */
export function sameEvals(a: Eval[], b: Eval[]): boolean {
  return a.length === b.length && a.every((e, i) => e.cp === b[i].cp && e.mate === b[i].mate && e.best === b[i].best);
}
