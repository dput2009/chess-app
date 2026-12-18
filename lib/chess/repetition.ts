/** Kunci posisi untuk aturan pengulangan: papan, giliran, hak rokade, en passant (tanpa hitungan langkah). */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/** Berapa kali posisi terakhir di `fens` sudah muncul (termasuk dirinya). */
export function repetitionCount(fens: string[]): number {
  if (!fens.length) return 0;
  const key = positionKey(fens[fens.length - 1]);
  return fens.reduce((n, f) => (positionKey(f) === key ? n + 1 : n), 0);
}
