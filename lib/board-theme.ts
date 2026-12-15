/** Tema warna papan. Disimpan per perangkat (localStorage) dan dipasang sebagai
 *  atribut `data-board-theme` di <html>; warnanya didefinisikan di globals.css. */
export const BOARD_THEMES = [
  { id: "original", label: "Original", light: "#e8e1d4", dark: "#8a95a6" },
  { id: "xboard", label: "XBoard", light: "#c8c365", dark: "#77a26d" },
  { id: "blue", label: "Blue", light: "#dee3e6", dark: "#8ca2ad" },
  { id: "grey", label: "Grey", light: "#dcdcdc", dark: "#9a9a9a" },
  { id: "scid-default", label: "Scid default", light: "#e0d070", dark: "#70a070" },
  { id: "scid-brown", label: "Scid brown", light: "#d0c0a0", dark: "#a08050" },
  { id: "scid-green", label: "Scid green", light: "#e0e4cc", dark: "#7d9e6e" },
] as const;

export type BoardThemeId = (typeof BOARD_THEMES)[number]["id"];

export const BOARD_THEME_KEY = "bidak:board-theme";
export const DEFAULT_BOARD_THEME: BoardThemeId = "original";

export function isBoardTheme(v: unknown): v is BoardThemeId {
  return BOARD_THEMES.some((t) => t.id === v);
}

/** Skrip kecil yang dijalankan sebelum render pertama agar papan tidak berkedip warna lama. */
export const BOARD_THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(BOARD_THEME_KEY)});if(t)document.documentElement.dataset.boardTheme=t}catch(e){}`;
