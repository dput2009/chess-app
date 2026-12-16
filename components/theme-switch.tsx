"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_UI_THEME, UI_THEMES, UI_THEME_EVENT, UI_THEME_KEY, isUiTheme, type UiThemeId } from "@/lib/ui-theme";

function read(): UiThemeId {
  try {
    const v = localStorage.getItem(UI_THEME_KEY);
    return isUiTheme(v) ? v : DEFAULT_UI_THEME;
  } catch {
    return DEFAULT_UI_THEME;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(UI_THEME_EVENT, cb);
  window.addEventListener("storage", cb); // tab lain mengganti tema
  return () => {
    window.removeEventListener(UI_THEME_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function setTheme(id: UiThemeId) {
  try {
    if (id === DEFAULT_UI_THEME) localStorage.removeItem(UI_THEME_KEY);
    else localStorage.setItem(UI_THEME_KEY, id);
  } catch {
    /* mode privat: tidak tersimpan */
  }
  // Skrip awal (UI_THEME_BOOT_SCRIPT) mendengarkan event ini dan memasang data-theme.
  window.dispatchEvent(new Event(UI_THEME_EVENT));
}

/** Pilihan tema tampilan: Sistem / Terang / Gelap. Tersimpan di perangkat ini. */
export function ThemeSwitch() {
  const current = useSyncExternalStore(subscribe, read, () => DEFAULT_UI_THEME);
  return (
    <div className="px-3 py-2">
      <div id="theme-switch-label" className="mb-1.5 text-xs text-muted">
        Tema
      </div>
      <div role="radiogroup" aria-labelledby="theme-switch-label" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
        {UI_THEMES.map((t) => {
          const active = t.id === current;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(t.id)}
              className={`rounded-md px-2 py-2 text-xs font-medium transition sm:py-1.5 ${
                active ? "bg-surface text-text shadow-sm ring-1 ring-line" : "text-muted hover:text-text"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
