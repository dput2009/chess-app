"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveProfileAction, type ProfileFormState } from "./actions";

const toUsername = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);

export function ProfileForm({
  initial,
  firstTime,
  pending: accountPending,
}: {
  initial: { display_name: string; username: string };
  firstTime: boolean;
  pending: boolean;
}) {
  const [state, action, saving] = useActionState<ProfileFormState, FormData>(saveProfileAction, { error: null, saved: false });
  const [username, setUsername] = useState(initial.username);

  return (
    <form action={action} className="mt-8 space-y-5 rounded-2xl border border-line bg-surface p-5">
      {firstTime && (
        <p className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
          Nama dari akun Google dipakai sementara. Ganti dengan alias pilihan Anda bila tidak ingin nama asli terlihat.
        </p>
      )}
      <label className="block">
        <span className="text-sm font-medium">Alias (nama tampilan)</span>
        <input
          name="display_name"
          defaultValue={initial.display_name}
          required
          minLength={2}
          maxLength={40}
          autoComplete="nickname"
          className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-base"
        />
        <span className="mt-1 block text-xs text-muted">2–40 karakter. Tampil di papan, klasemen, dan riwayat.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Username</span>
        <div className="mt-1.5 flex items-center rounded-lg border border-line bg-ink px-3">
          <span className="text-muted">@</span>
          <input
            name="username"
            value={username}
            onChange={(e) => setUsername(toUsername(e.target.value))}
            required
            minLength={3}
            maxLength={20}
            pattern="[a-z0-9_]{3,20}"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent py-2.5 pl-1 text-base outline-none"
          />
        </div>
        <span className="mt-1 block text-xs text-muted">3–20 karakter: huruf kecil, angka, garis bawah. Harus unik.</span>
      </label>

      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      {state.saved && !state.error && <p className="text-sm text-ok">✓ Profil tersimpan.</p>}

      <div className="flex items-center gap-3">
        <button
          disabled={saving}
          className="rounded-xl bg-gold px-5 py-2.5 font-medium text-on-accent transition hover:bg-gold-strong disabled:opacity-60"
        >
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
        <Link href={accountPending ? "/welcome" : "/"} className="text-sm text-muted hover:text-text">
          {accountPending ? "Kembali" : "Ke lobby"}
        </Link>
      </div>
    </form>
  );
}
