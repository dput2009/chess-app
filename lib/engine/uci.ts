// Parser output protokol UCI (Stockfish). Fungsi murni — dipakai lawan komputer & analisis.

export interface UciInfo {
  depth: number;
  multipv: number;
  /** Skor centipawn dari sudut pandang pihak yang melangkah. */
  cp: number | null;
  /** Mat dalam N langkah (negatif = pihak yang melangkah kena mat). */
  mate: number | null;
  pv: string[];
}

/** `info depth … score cp|mate … pv …` → UciInfo; baris info lain (currmove, string) → null. */
export function parseInfo(line: string): UciInfo | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  const t = line.split(/\s+/);
  const num = (key: string) => {
    const i = t.indexOf(key);
    return i >= 0 && i + 1 < t.length ? Number(t[i + 1]) : NaN;
  };
  const depth = num("depth");
  if (!Number.isFinite(depth)) return null;
  const s = t.indexOf("score");
  const kind = t[s + 1];
  const value = Number(t[s + 2]);
  if (!Number.isFinite(value) || (kind !== "cp" && kind !== "mate")) return null;
  const pvAt = t.indexOf("pv");
  const multipv = num("multipv");
  return {
    depth,
    multipv: Number.isFinite(multipv) ? multipv : 1,
    cp: kind === "cp" ? value : null,
    mate: kind === "mate" ? value : null,
    pv: pvAt >= 0 ? t.slice(pvAt + 1) : [],
  };
}

/** `bestmove e2e4 [ponder e7e5]` → { best }; `bestmove (none)` → { best: null }. */
export function parseBestMove(line: string): { best: string | null; ponder: string | null } | null {
  const m = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/.exec(line);
  if (!m) return null;
  const best = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m[1]) ? m[1] : null;
  return { best, ponder: m[2] ?? null };
}
