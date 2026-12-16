/** Tema tampilan (terang/gelap). Pilihan disimpan per perangkat (localStorage);
 *  hasilnya dipasang sebagai atribut `data-theme` di <html>, warnanya di globals.css. */
export const UI_THEMES = [
  { id: "system", label: "Sistem" },
  { id: "light", label: "Terang" },
  { id: "dark", label: "Gelap" },
] as const;

export type UiThemeId = (typeof UI_THEMES)[number]["id"];

export const UI_THEME_KEY = "bidak:theme";
export const DEFAULT_UI_THEME: UiThemeId = "system";
export const UI_THEME_EVENT = "bidak:theme";

export function isUiTheme(v: unknown): v is UiThemeId {
  return UI_THEMES.some((t) => t.id === v);
}

/** Skrip yang jalan sebelum render pertama: memasang data-theme agar halaman tidak berkedip,
 *  dan mengikuti perubahan tema sistem selama pilihan pengguna "Sistem". */
export const UI_THEME_BOOT_SCRIPT = `(function(){var k=${JSON.stringify(UI_THEME_KEY)},d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: light)");function p(){try{var v=localStorage.getItem(k);if(v==="light"||v==="dark")return v}catch(e){}return "system"}function a(){var v=p();d.dataset.theme=v==="system"?(m.matches?"light":"dark"):v}a();m.addEventListener("change",a);window.addEventListener(${JSON.stringify(UI_THEME_EVENT)},a);window.addEventListener("storage",function(e){if(e.key===k)a()})})();`;
