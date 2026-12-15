import type { MoveClass } from "./accuracy";

/** Warna penanda di atas --surface. Diuji bisa dibedakan termasuk oleh pengguna buta warna; selalu disertai simbol. */
export const MARK_COLOR: Record<MoveClass, string | undefined> = {
  best: undefined,
  good: undefined,
  inaccuracy: "#3d8fd0",
  mistake: "#c8921c",
  blunder: "#dc4a3a",
};
