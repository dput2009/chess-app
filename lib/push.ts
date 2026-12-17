"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Notifikasi push di perangkat ini. Kunci publik VAPID memang untuk umum; pasangannya hanya ada di
 * secret Edge Function `push-send`. Instalasi lain (fork) mengisi NEXT_PUBLIC_VAPID_PUBLIC_KEY sendiri.
 */
const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??
  "BBKKQiUnD3a54B4wEgqPfafy5vE1-RjSYf_HwcyCkvYkMCg571jTyNnGgE4H78w0GLBQVC2C0oR5ZuTimkttS0U";

export type PushState =
  | "loading"
  | "unsupported" // browser tidak punya Web Push
  | "needs-install" // iPhone/iPad: harus dipasang di layar utama dulu
  | "denied" // izin diblokir di pengaturan browser
  | "off"
  | "on";

export type PushError = "denied" | "failed" | null;

let state: PushState = "loading";
let started = false;
const listeners = new Set<() => void>();

function set(next: PushState) {
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}

function isAppleMobile(): boolean {
  // iPadOS menyamar sebagai Mac, tetapi punya layar sentuh
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export function urlBase64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const raw = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const sameKey = (a: ArrayBuffer | null, b: Uint8Array) => {
  if (!a || a.byteLength !== b.length) return false;
  const x = new Uint8Array(a);
  return b.every((v, i) => v === x[i]);
};

async function save(sub: PushSubscription): Promise<void> {
  const { endpoint, keys } = sub.toJSON();
  const { error } = await createClient().rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys?.p256dh,
    p_auth: keys?.auth,
  });
  if (error) throw new Error(error.message);
}

/** Baca keadaan perangkat; bila sudah berlangganan, pastikan server mencatat akun yang sedang masuk. */
async function refresh() {
  if (!supported()) {
    set(isAppleMobile() && !isInstalled() ? "needs-install" : "unsupported");
    return;
  }
  if (Notification.permission === "denied") {
    set("denied");
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = Notification.permission === "granted" ? await reg?.pushManager.getSubscription() : null;
  if (!sub) {
    set("off");
    return;
  }
  try {
    await save(sub);
    set("on");
  } catch {
    set("off");
  }
}

/** Harus dipanggil langsung dari klik: browser menolak permintaan izin tanpa aksi pengguna. */
export async function enablePush(): Promise<PushError> {
  if (!supported()) {
    await refresh();
    return "failed";
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    set(permission === "denied" ? "denied" : "off");
    return "denied";
  }
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const reg = await navigator.serviceWorker.ready;
    const key = urlBase64ToBytes(VAPID_PUBLIC_KEY);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub.options.applicationServerKey, key)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await save(sub);
    set("on");
    return null;
  } catch (e) {
    console.error("push", e);
    set("off");
    return "failed";
  }
}

/** Hapus langganan perangkat ini (tombol di menu, dan sebelum keluar akun). */
export async function disablePush(): Promise<void> {
  if (!supported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await createClient().rpc("delete_push_subscription", { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch (e) {
    console.error("push", e);
  }
  set(Notification.permission === "denied" ? "denied" : "off");
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) {
    started = true;
    void refresh().catch(() => set("off"));
  }
  return () => {
    listeners.delete(cb);
  };
}

export function usePushState(): PushState {
  return useSyncExternalStore(subscribe, () => state, () => "loading" as const);
}
