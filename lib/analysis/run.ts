"use client";

import { Chess } from "chess.js";
import { StockfishEngine } from "@/lib/engine/stockfish";
import { CHECKMATE_CP, type Eval } from "./accuracy";
import { ANALYSIS_DEPTH } from "./config";

/** Bila satu posisi lebih lama dari ini, engine dianggap macet. */
const POSITION_TIMEOUT_MS = 120_000;

interface Options {
  uci: string[];
  /** Hasil yang sudah ada (dari percobaan sebelumnya); diisi di tempat supaya bisa dilanjutkan. */
  partial: (Eval | undefined)[];
  onProgress: (done: number, total: number) => void;
  signal: AbortSignal;
}

/** HP: 2 worker (panas & baterai); desktop: sampai 4. Selalu sisakan satu core untuk tampilan. */
function workerCount(): number {
  const cores = navigator.hardwareConcurrency || 2;
  const max = window.matchMedia("(pointer: coarse)").matches ? 2 : 4;
  return Math.max(1, Math.min(max, cores - 1));
}

/** Posisi yang sudah berakhir di papan tidak perlu engine. */
function terminalEval(game: Chess): Eval | null {
  if (game.isCheckmate()) return { cp: game.turn() === "w" ? -CHECKMATE_CP : CHECKMATE_CP, mate: null, best: null };
  if (game.isDraw()) return { cp: 0, mate: null, best: null };
  return null;
}

/** Evaluasi semua posisi sebuah game (dari posisi awal sampai akhir), dari sudut pandang Putih. */
export async function analyzePositions({ uci, partial, onProgress, signal }: Options): Promise<Eval[]> {
  const total = uci.length + 1;
  const game = new Chess();
  for (const u of uci) game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const last = terminalEval(game);
  if (last) partial[total - 1] = last;

  const queue = Array.from({ length: total }, (_, i) => i).filter((i) => !partial[i]);
  const report = () => onProgress(partial.filter(Boolean).length, total);
  report();

  const engines: StockfishEngine[] = [];
  let abort: (e: Error) => void = () => {};
  const aborted = new Promise<never>((_, reject) => (abort = reject));
  aborted.catch(() => {});
  const onAbort = () => abort(new DOMException("Dibatalkan", "AbortError"));
  if (signal.aborted) onAbort();
  signal.addEventListener("abort", onAbort);

  const work = async (engine: StockfishEngine) => {
    await engine.ready;
    while (queue.length > 0) {
      const i = queue.shift()!;
      await engine.newGame(); // kosongkan hash → hasil tidak bergantung pada urutan atau jumlah worker
      let timer: number | undefined;
      const stalled = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error("ENGINE_STALLED")), POSITION_TIMEOUT_MS);
      });
      const { best, info } = await Promise.race([
        engine.search({ moves: uci.slice(0, i), depth: ANALYSIS_DEPTH }),
        stalled,
      ]).finally(() => window.clearTimeout(timer));
      if (!info) throw new Error("ENGINE_NO_SCORE");
      const sign = i % 2 === 0 ? 1 : -1; // skor UCI dari sudut pandang pihak yang melangkah
      partial[i] = {
        cp: info.cp === null ? null : sign * info.cp || 0, // "|| 0" membuang −0
        mate: info.mate === null ? null : sign * info.mate,
        best,
      };
      report();
    }
  };

  try {
    const n = Math.min(workerCount(), queue.length);
    for (let k = 0; k < n; k++) engines.push(new StockfishEngine());
    await Promise.race([Promise.all(engines.map(work)), aborted]);
    return partial as Eval[];
  } finally {
    signal.removeEventListener("abort", onAbort);
    queue.length = 0;
    for (const e of engines) e.terminate();
  }
}
