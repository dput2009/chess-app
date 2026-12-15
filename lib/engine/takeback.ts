/**
 * Undo melawan komputer: panjang riwayat baru setelah "ambil kembali".
 * Hasilnya posisi terakhir di mana giliran pemain, sebelum langkah terakhir pemain
 * (membatalkan balasan komputer + langkah pemain, atau hanya langkah pemain bila komputer
 * belum membalas). null = tidak ada langkah pemain yang bisa dibatalkan.
 */
export function takebackLength(plies: number, player: "w" | "b"): number | null {
  const parity = player === "w" ? 0 : 1; // giliran pemain saat panjang riwayat berparitas ini
  let target = plies - 1;
  if (target < 0) return null;
  if (target % 2 !== parity) target -= 1;
  return target >= parity ? target : null;
}
