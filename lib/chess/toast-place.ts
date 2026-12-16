/** Ukuran terbesar label kejadian game (components/shout-overlay.tsx), termasuk jarak amannya. */
export const TOAST = { width: 272, height: 40, gap: 8 } as const;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Tempat label kecil supaya tidak menutupi papan: di atas layar bila papan mulai di bawahnya,
 * lalu tepat di bawah papan, lalu di samping kanan papan (HP mendatar). `x` adalah titik tengah label.
 */
export function toastPlace(board: Box | null, view: { width: number; height: number }): { x: number; y: number } {
  const { width, height, gap } = TOAST;
  const half = width / 2 + gap;
  const clamp = (x: number) => Math.max(Math.min(x, view.width - half), Math.min(half, view.width / 2));
  if (!board) return { x: view.width / 2, y: gap };

  const center = clamp((board.left + board.right) / 2);
  const need = height + 2 * gap;
  if (board.top >= need) return { x: center, y: gap };
  if (board.bottom >= 0 && view.height - board.bottom >= need) return { x: center, y: board.bottom + gap };
  if (view.width - board.right >= width + 2 * gap) return { x: (board.right + view.width) / 2, y: gap };
  return { x: center, y: gap };
}
