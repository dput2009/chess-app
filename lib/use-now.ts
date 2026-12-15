"use client";

import { useSyncExternalStore } from "react";

/**
 * Waktu sekarang (ms), diperbarui tiap `intervalMs`. Null saat render server / sebelum hidrasi,
 * sehingga tampilan bergantung waktu tidak menyebabkan beda render server-klien.
 */
export function useNow(intervalMs = 1000): number | null {
  return useSyncExternalStore(
    (onChange) => {
      const t = window.setInterval(onChange, intervalMs);
      return () => window.clearInterval(t);
    },
    // dibulatkan per interval → nilai stabil di antara dua detak
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => null,
  );
}
