"use client";

import { useSyncExternalStore } from "react";

/** Efek game yang bisa dimatikan pengguna. Pilihan disimpan per perangkat (localStorage), bawaan menyala. */
export const GAME_FX = [
  { id: "sound", label: "Suara game", key: "bidak:sound" },
  { id: "shout", label: "Teks besar", key: "bidak:shout-text" },
] as const;

export type GameFxId = (typeof GAME_FX)[number]["id"];

export const GAME_FX_EVENT = "bidak:game-fx";

const keyOf = (id: GameFxId) => GAME_FX.find((f) => f.id === id)!.key;

export function isFxOn(id: GameFxId): boolean {
  try {
    return localStorage.getItem(keyOf(id)) !== "off";
  } catch {
    return true;
  }
}

export function setFx(id: GameFxId, on: boolean) {
  try {
    if (on) localStorage.removeItem(keyOf(id));
    else localStorage.setItem(keyOf(id), "off");
  } catch {
    /* mode privat: tidak tersimpan */
  }
  window.dispatchEvent(new Event(GAME_FX_EVENT));
}

export function subscribeFx(cb: () => void) {
  window.addEventListener(GAME_FX_EVENT, cb);
  window.addEventListener("storage", cb); // tab lain mengubah pilihan
  return () => {
    window.removeEventListener(GAME_FX_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useFxOn(id: GameFxId): boolean {
  return useSyncExternalStore(subscribeFx, () => isFxOn(id), () => true);
}
