"use client";

import { useEffect, useState } from "react";
import { useFxOn } from "@/lib/game-fx";

export type ShoutKind = "start" | "check" | "mate" | "resign";
export type ShoutDetail = { kind: ShoutKind; ms: number };

const TEXT: Record<ShoutKind, { big: string; small: string; icon: string }> = {
  start: { big: "ARE YOU READYYYY?!", small: "Permainan dimulai", icon: "♞" },
  check: { big: "SKAAAAKK!!", small: "Raja diserang", icon: "♚" },
  mate: { big: "SKAK MAT!!", small: "Permainan selesai", icon: "♚" },
  resign: { big: "MENYERAAAH!", small: "Bendera putih dikibarkan", icon: "🏳️" },
};

/** Teks besar yang muncul bersamaan dengan suara game (dipicu event "bidak:shout"). Bisa dimatikan di menu akun. */
export function ShoutOverlay() {
  const enabled = useFxOn("shout");
  const [shout, setShout] = useState<(ShoutDetail & { id: number }) | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const onShout = (e: Event) => {
      const d = (e as CustomEvent<ShoutDetail>).detail;
      const ms = Math.max(1100, Math.min(d.ms, 2600));
      setShout({ ...d, ms, id: Date.now() });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShout(null), ms);
    };
    window.addEventListener("bidak:shout", onShout);
    return () => {
      window.removeEventListener("bidak:shout", onShout);
      window.clearTimeout(timer);
    };
  }, []);

  if (!enabled || !shout) return null;
  const t = TEXT[shout.kind];
  return (
    <div
      key={shout.id}
      aria-live="assertive"
      className={`shout-root shout-${shout.kind} pointer-events-none fixed inset-0 z-[100] grid place-items-center overflow-hidden px-4`}
      style={{ ["--shout-ms" as string]: `${shout.ms}ms` }}
    >
      <div className="shout-flash absolute inset-0" />
      <div className="shout-card relative text-center">
        <div className="shout-icon mx-auto mb-1 text-6xl sm:text-7xl">{t.icon}</div>
        <div className="shout-big font-display text-5xl font-bold leading-none tracking-tight sm:text-7xl md:text-8xl">{t.big}</div>
        <div className="shout-small mt-3 text-sm font-semibold uppercase tracking-[0.3em] sm:text-base">{t.small}</div>
      </div>
    </div>
  );
}
