"use client";

import { useCallback, useEffect, useRef } from "react";

const isAway = () => document.visibilityState === "hidden" || !document.hasFocus();

/**
 * Fair-play: total ms aplikasi tidak aktif (tab tersembunyi atau jendela tidak fokus)
 * selama `active` bernilai true untuk giliran `key` (mis. nomor ply).
 * Penghitung direset setiap kali `key` berganti. Mengembalikan fungsi pembaca.
 */
export function useAwayTime(active: boolean, key: number): (forKey: number) => number {
  const s = useRef({ key: -1, total: 0, since: null as number | null });

  useEffect(() => {
    if (!active) return;
    const st = s.current;
    if (st.key !== key) {
      st.key = key;
      st.total = 0;
      st.since = isAway() ? Date.now() : null;
    }
    const update = () => {
      const now = Date.now();
      if (isAway()) {
        if (st.since === null) st.since = now;
      } else if (st.since !== null) {
        st.total += now - st.since;
        st.since = null;
      }
    };
    document.addEventListener("visibilitychange", update);
    window.addEventListener("blur", update);
    window.addEventListener("focus", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("blur", update);
      window.removeEventListener("focus", update);
    };
  }, [active, key]);

  return useCallback((forKey: number) => {
    const st = s.current;
    if (st.key !== forKey) return 0;
    return Math.round(st.total + (st.since !== null ? Date.now() - st.since : 0));
  }, []);
}
