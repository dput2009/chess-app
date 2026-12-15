"use client";

import { useSyncExternalStore } from "react";
import {
  BOARD_THEMES,
  BOARD_THEME_KEY,
  DEFAULT_BOARD_THEME,
  isBoardTheme,
  type BoardThemeId,
} from "@/lib/board-theme";

const EVENT = "bidak:board-theme";

function read(): BoardThemeId {
  try {
    const v = localStorage.getItem(BOARD_THEME_KEY);
    return isBoardTheme(v) ? v : DEFAULT_BOARD_THEME;
  } catch {
    return DEFAULT_BOARD_THEME;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // tab lain mengganti tema
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function setTheme(id: BoardThemeId) {
  try {
    localStorage.setItem(BOARD_THEME_KEY, id);
  } catch {
    /* mode privat: tetap berlaku untuk sesi ini */
  }
  document.documentElement.dataset.boardTheme = id;
  window.dispatchEvent(new Event(EVENT));
}

/** Pemilih warna papan (lipat/buka). Pilihan tersimpan di perangkat ini. */
export function BoardThemePicker({ className = "" }: { className?: string }) {
  const current = useSyncExternalStore(subscribe, read, () => DEFAULT_BOARD_THEME);
  const active = BOARD_THEMES.find((t) => t.id === current) ?? BOARD_THEMES[0];

  return (
    <details className={`group rounded-xl border border-line bg-surface-2 ${className}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-3 lg:py-2 [&::-webkit-details-marker]:hidden">
        <Swatch light={active.light} dark={active.dark} />
        <span className="flex-1">Warna papan</span>
        <span className="text-xs text-muted">{active.label}</span>
        <span aria-hidden className="text-muted transition group-open:rotate-180">▾</span>
      </summary>
      <div role="radiogroup" aria-label="Warna papan" className="grid grid-cols-4 gap-2 border-t border-line p-2">
        {BOARD_THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={t.id === current}
            onClick={() => setTheme(t.id)}
            className={`flex flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] leading-tight transition ${
              t.id === current ? "bg-gold/15 text-gold-strong ring-1 ring-gold/60" : "text-muted hover:bg-surface"
            }`}
          >
            <Swatch light={t.light} dark={t.dark} size="lg" />
            <span className="text-center">{t.label}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

function Swatch({ light, dark, size = "sm" }: { light: string; dark: string; size?: "sm" | "lg" }) {
  return (
    <span aria-hidden className={`grid shrink-0 grid-cols-2 overflow-hidden rounded ${size === "lg" ? "size-10" : "size-5"}`}>
      <span style={{ background: light }} />
      <span style={{ background: dark }} />
      <span style={{ background: dark }} />
      <span style={{ background: light }} />
    </span>
  );
}
