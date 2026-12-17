"use client";

import { useState } from "react";
import { disablePush, enablePush, usePushState } from "@/lib/push";
import { PushHelp } from "./push-help";

/** Tombol nyala/mati notifikasi di menu akun, untuk perangkat ini. */
export function PushSwitch() {
  const state = usePushState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const on = state === "on";
  const canToggle = on || state === "off";

  async function toggle() {
    setBusy(true);
    setFailed(false);
    if (on) await disablePush();
    else setFailed((await enablePush()) === "failed");
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy || !canToggle}
        onClick={() => void toggle()}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-sm transition hover:bg-surface-2 disabled:opacity-60 sm:py-2"
      >
        <span className="flex-1">Notifikasi</span>
        <span className="text-xs text-muted">{busy ? "…" : on ? "Nyala" : "Mati"}</span>
        <span
          aria-hidden
          className={`flex h-5 w-9 items-center rounded-full p-0.5 ring-1 ring-line transition ${on ? "justify-end bg-gold" : "justify-start bg-surface-2"}`}
        >
          <span className={`size-4 rounded-full ${on ? "bg-on-accent" : "bg-muted"}`} />
        </span>
      </button>
      <PushHelp state={state} failed={failed} className="px-3 pb-2" />
    </>
  );
}
