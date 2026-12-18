import { Chess } from "chess.js";

/**
 * Jenis skak pada posisi `fen`, untuk suara dan label:
 * "mate" = skakmat (raja diserang dan tidak ada langkah sah), "check" = skak biasa
 * (raja diserang tetapi masih ada langkah sah), null = raja tidak diserang (termasuk pat).
 * Penentuan langkah sah (bidak terpaku, rokade, dsb.) sepenuhnya dari chess.js.
 */
export function checkKind(fen: string): "check" | "mate" | null {
  try {
    const c = new Chess(fen);
    return c.isCheckmate() ? "mate" : c.inCheck() ? "check" : null;
  } catch {
    return null;
  }
}
