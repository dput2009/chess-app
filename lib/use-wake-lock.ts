"use client";

import { useEffect } from "react";

/**
 * Menjaga layar tetap menyala selama `active` (mis. sedang bermain), supaya HP tidak mengunci
 * layar saat pemain berpikir lama. Layar yang terkunci menghentikan browser, dan server
 * akan menganggap pemain terputus. Diminta ulang tiap halaman kembali terlihat.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) void l.release().catch(() => {});
        else lock = l;
      } catch {
        /* ditolak (hemat daya, tidak didukung): abaikan */
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
