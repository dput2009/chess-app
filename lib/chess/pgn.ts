import { Chess, type Move } from "chess.js";
import { parseUci } from "./status";

export interface Replay {
  game: Chess;
  /** FEN per ply; fens[0] = posisi awal. */
  fens: string[];
  history: Move[];
}

/** Mainkan ulang daftar langkah UCI dari posisi awal (riwayat lengkap → deteksi 3x ulang). */
export function replayUci(uci: string[], startFen?: string): Replay {
  const game = new Chess(startFen);
  const fens = [game.fen()];
  for (const u of uci) {
    const m = parseUci(u);
    if (!m) break;
    try {
      game.move(m);
    } catch {
      break;
    }
    fens.push(game.fen());
  }
  return { game, fens, history: game.history({ verbose: true }) };
}

/** Baca PGN tersimpan menjadi posisi per ply untuk replay. Melempar error bila PGN rusak. */
export function replayPgn(pgn: string): Replay & { headers: Record<string, string> } {
  const source = new Chess();
  source.loadPgn(pgn);
  const history = source.history({ verbose: true });
  const fens = history.length ? [history[0].before, ...history.map((m) => m.after)] : [source.fen()];
  return { game: source, fens, history, headers: source.getHeaders() };
}

/** Susun PGN dengan header standar dari daftar langkah UCI. */
export function buildPgn(uci: string[], headers: Record<string, string>): string {
  const { game } = replayUci(uci);
  for (const [k, v] of Object.entries(headers)) game.setHeader(k, v);
  return game.pgn();
}

export function pgnDate(d = new Date()): string {
  return d.toISOString().slice(0, 10).replaceAll("-", ".");
}
