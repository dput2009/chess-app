"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { disablePush } from "@/lib/push";
import { GameFxSwitch } from "./game-fx-switch";
import { PushSwitch } from "./push-switch";
import { ThemeSwitch } from "./theme-switch";

interface Props {
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isAdmin: boolean;
}

const item = "block w-full rounded-lg px-3 py-3 text-left text-sm transition hover:bg-surface-2 sm:py-2";

/** Avatar di header → menu Profil, Admin, Tentang, Tema, Suara, Notifikasi, Keluar. Satu tombol saja supaya header muat di layar HP sempit. */
export function AccountMenu({ displayName, username, avatarUrl, isAdmin }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  // Perangkat yang sudah keluar tidak boleh terus menerima notifikasi akun ini.
  async function signOut(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    await Promise.race([disablePush(), new Promise((r) => window.setTimeout(r, 3000))]);
    form.submit();
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label="Menu akun"
        className="flex items-center gap-2 rounded-lg px-1 py-1.5 transition hover:bg-surface sm:gap-3 sm:px-2"
      >
        <span className="hidden text-right sm:block">
          <span className="block text-sm font-medium leading-tight">{displayName}</span>
          <span className="block text-xs text-muted">@{username}</span>
        </span>
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full border border-line" />
        ) : (
          <span className="grid size-8 place-items-center rounded-full bg-surface-2 text-sm">
            {displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span aria-hidden className={`text-xs text-muted transition ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>
      {open && (
        <div
          id="account-menu"
          className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-4.5rem)] w-56 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-2xl shadow-black/50"
        >
          <div className="border-b border-line px-3 pt-1.5 pb-2.5 sm:hidden">
            <div className="truncate text-sm font-medium">{displayName}</div>
            <div className="truncate text-xs text-muted">@{username}</div>
          </div>
          <Link href="/profile" onClick={close} className={item}>
            Profil saya
          </Link>
          {isAdmin && (
            <Link href="/admin" onClick={close} className={`${item} text-gold`}>
              Admin
            </Link>
          )}
          <Link href="/tentang" onClick={close} className={`${item} text-muted`}>
            Tentang &amp; lisensi
          </Link>
          <div className="mt-1 border-t border-line pt-1">
            <ThemeSwitch />
          </div>
          <div className="mt-1 border-t border-line pt-1">
            <PushSwitch />
            <GameFxSwitch />
          </div>
          <form action="/auth/signout" method="post" onSubmit={(e) => void signOut(e)} className="mt-1 border-t border-line pt-1">
            <button className={`${item} text-danger`}>Keluar</button>
          </form>
        </div>
      )}
    </div>
  );
}
