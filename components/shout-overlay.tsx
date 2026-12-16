"use client";

import { useEffect, useState } from "react";
import { TOAST, toastPlace } from "@/lib/chess/toast-place";
import { useFxOn } from "@/lib/game-fx";

export type ShoutKind = "start" | "check" | "mate" | "resign";
export type ShoutDetail = { kind: ShoutKind; ms: number };

const TEXT: Record<ShoutKind, { title: string; note: string; icon: string; tone: string }> = {
  start: { title: "Are you ready?", note: "Permainan dimulai", icon: "♞", tone: "bg-gold/15 text-gold" },
  check: { title: "Skak!", note: "Raja diserang", icon: "♚", tone: "bg-danger/15 text-danger" },
  mate: { title: "Skak mat!", note: "Permainan selesai", icon: "♚", tone: "bg-danger/15 text-danger" },
  resign: { title: "Menyerah", note: "Permainan selesai", icon: "🏳️", tone: "bg-surface-2 text-muted" },
};

/**
 * Label kecil yang muncul bersamaan dengan suara game (dipicu event "bidak:shout").
 * Letaknya dihitung agar tidak menutupi papan. Bisa dimatikan di menu akun.
 */
export function ShoutOverlay() {
  const enabled = useFxOn("shout");
  const [shout, setShout] = useState<(ShoutDetail & { id: number; x: number; y: number }) | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const onShout = (e: Event) => {
      const d = (e as CustomEvent<ShoutDetail>).detail;
      const ms = Math.max(1400, Math.min(d.ms, 2200));
      const board = document.querySelector("[data-chess-board]")?.getBoundingClientRect() ?? null;
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      setShout({ ...d, ...toastPlace(board, view), ms, id: Date.now() });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShout(null), ms);
    };
    window.addEventListener("bidak:shout", onShout);
    return () => {
      window.removeEventListener("bidak:shout", onShout);
      window.clearTimeout(timer);
    };
  }, []);

  const t = enabled && shout ? TEXT[shout.kind] : null;
  return (
    <div role="status" className="pointer-events-none">
      {t && shout && (
        <div
          key={shout.id}
          className="fixed z-[100] flex -translate-x-1/2 justify-center"
          style={{ left: shout.x, top: shout.y, width: TOAST.width, height: TOAST.height, ["--shout-ms" as string]: `${shout.ms}ms` }}
        >
          <div className="shout-toast flex h-full items-center gap-2 rounded-full border border-line bg-surface pr-4 pl-1.5 whitespace-nowrap shadow-lg shadow-black/25">
            <span aria-hidden className={`shout-icon grid size-7 place-items-center rounded-full text-base leading-none ${t.tone}`}>
              {t.icon}
            </span>
            <span className="text-sm font-semibold">{t.title}</span>
            <span className="text-xs text-muted">{t.note}</span>
          </div>
        </div>
      )}
    </div>
  );
}
