"use client";

import { useState, useSyncExternalStore } from "react";
import { enablePush, usePushState } from "@/lib/push";
import { PushHelp } from "./push-help";

const KEY = "bidak:push-later";
const EVENT = "bidak:push-later";
/** "Nanti" menyembunyikan ajakan selama ini. */
const LATER_MS = 24 * 3_600_000;

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

function isSnoozed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < LATER_MS;
  } catch {
    return false;
  }
}

function snooze() {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* mode privat: muncul lagi di halaman berikutnya */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Ajakan menyalakan notifikasi. Hilang sendiri begitu menyala, atau 24 jam bila ditunda. */
export function PushPrompt({ className = "" }: { className?: string }) {
  const state = usePushState();
  const snoozed = useSyncExternalStore(subscribe, isSnoozed, () => true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (state === "loading" || state === "on" || snoozed) return null;

  async function enable() {
    setBusy(true);
    setFailed((await enablePush()) === "failed");
    setBusy(false);
  }

  return (
    <section aria-label="Notifikasi" className={`rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <span className="text-2xl" aria-hidden>
          🔔
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <div className="font-semibold">Nyalakan notifikasi</div>
          <div className="text-sm text-muted">Anda diberi tahu saat room liga dibuka dan saat lawan menunggu, jadi tidak kalah WO.</div>
          <PushHelp state={state} failed={failed} className="mt-2" />
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {state === "off" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void enable()}
              className="flex-1 rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-60 sm:flex-none"
            >
              {busy ? "Menunggu izin…" : "Nyalakan"}
            </button>
          )}
          <button type="button" onClick={snooze} className="rounded-xl border border-line px-4 py-2.5 text-sm text-muted transition hover:text-text">
            Nanti
          </button>
        </div>
      </div>
    </section>
  );
}
