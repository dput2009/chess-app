"use client";

import { parseBestMove, parseInfo, type UciInfo } from "./uci";

/** Stockfish 19 lite, single-thread: ±1,8 MB, tidak butuh header cross-origin isolation. */
export const ENGINE_URL = "/stockfish/stockfish-19-lite-single.js";
const LOAD_TIMEOUT_MS = 45_000; // unduh wasm pertama kali via data seluler bisa lambat

export interface SearchResult {
  best: string | null;
  info: UciInfo | null;
}

/**
 * Pembungkus Web Worker Stockfish (protokol UCI via postMessage).
 * Satu pencarian berjalan dalam satu waktu; pencarian baru menghentikan yang lama.
 */
export class StockfishEngine {
  private worker: Worker;
  private listeners = new Set<(line: string) => void>();
  private searching: Promise<SearchResult> | null = null;
  private failed: ((e: Error) => void) | null = null;
  readonly ready: Promise<void>;

  constructor(url = ENGINE_URL) {
    this.worker = new Worker(url);
    this.worker.onmessage = (e: MessageEvent) => {
      const line = String(e.data);
      for (const l of [...this.listeners]) l(line);
    };
    this.worker.onerror = () => this.failed?.(new Error("ENGINE_LOAD_FAILED"));
    this.ready = new Promise<void>((resolve, reject) => {
      this.failed = reject;
      const timer = setTimeout(() => reject(new Error("ENGINE_LOAD_TIMEOUT")), LOAD_TIMEOUT_MS);
      const off = this.on((line) => {
        if (line === "uciok") {
          clearTimeout(timer);
          off();
          resolve();
        }
      });
      this.send("uci");
    });
    this.ready.catch(() => {}); // ditangani pemanggil
  }

  private on(fn: (line: string) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private send(cmd: string) {
    this.worker.postMessage(cmd);
  }

  private async isReady() {
    await new Promise<void>((resolve) => {
      const off = this.on((line) => {
        if (line === "readyok") {
          off();
          resolve();
        }
      });
      this.send("isready");
    });
  }

  /** Atur opsi UCI, mis. { "Skill Level": 5 }. */
  async configure(options: Record<string, string | number | boolean>) {
    await this.ready;
    for (const [name, value] of Object.entries(options)) this.send(`setoption name ${name} value ${value}`);
    await this.isReady();
  }

  async newGame() {
    await this.ready;
    this.send("ucinewgame");
    await this.isReady();
  }

  /**
   * Cari langkah terbaik dari posisi awal + daftar langkah UCI (riwayat penuh → engine tahu pengulangan).
   * Tanpa movetimeMs, pencarian hanya dibatasi kedalaman (hasil deterministik, dipakai analisis).
   */
  async search(opts: { moves: string[]; depth: number; movetimeMs?: number }): Promise<SearchResult> {
    await this.ready;
    if (this.searching) {
      this.send("stop");
      await this.searching;
    }
    const run = new Promise<SearchResult>((resolve) => {
      let info: UciInfo | null = null;
      const off = this.on((line) => {
        const i = parseInfo(line);
        if (i && i.multipv === 1) info = i;
        const bm = parseBestMove(line);
        if (bm) {
          off();
          resolve({ best: bm.best, info });
        }
      });
    });
    this.searching = run;
    this.send(`position startpos${opts.moves.length ? ` moves ${opts.moves.join(" ")}` : ""}`);
    this.send(`go depth ${opts.depth}${opts.movetimeMs ? ` movetime ${opts.movetimeMs}` : ""}`);
    const result = await run;
    if (this.searching === run) this.searching = null;
    return result;
  }

  /** Hentikan pencarian yang berjalan (hasilnya tetap dikirim, pemanggil boleh mengabaikan). */
  stop() {
    if (this.searching) this.send("stop");
  }

  terminate() {
    this.listeners.clear();
    this.worker.terminate();
  }
}
