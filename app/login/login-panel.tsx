"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-next";

const ERRORS: Record<string, string> = {
  not_allowed: "Email ini belum terdaftar. Minta admin menambahkan email Anda ke daftar pemain.",
  auth_failed: "Login gagal. Silakan coba lagi.",
};

export function LoginPanel() {
  const params = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(ERRORS[params.get("error") ?? ""] ?? null);

  async function signInWithGoogle() {
    setLoading(true);
    setError(null);
    const next = safeNextPath(params.get("next"));
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setError(ERRORS.auth_failed);
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-2xl shadow-black/30">
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={loading}
        className="flex w-full items-center justify-center gap-3 rounded-xl bg-text px-4 py-3 font-medium text-ink transition hover:bg-text/85 disabled:opacity-60"
      >
        <GoogleMark />
        {loading ? "Mengalihkan…" : "Masuk dengan Google"}
      </button>
      {LOCAL_SUPABASE && <LocalTestLogin next={safeNextPath(params.get("next"))} />}
    </div>
  );
}

// Login akun tes (supabase/seed.sql). Hanya tampil bila app memakai Supabase lokal,
// karena Google OAuth tidak dikonfigurasi di `supabase start`.
const LOCAL_SUPABASE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");

function LocalTestLogin({ next }: { next: string }) {
  const [who, setWho] = useState("tes1");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setErr(null);
    const { error } = await createClient().auth.signInWithPassword({ email: `${who}@bidak.local`, password: "bidak123" });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    window.location.assign(next);
  }

  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="mb-2 text-xs text-muted">Mode lokal · akun tes (password bidak123)</p>
      <div className="flex gap-2">
        <select value={who} onChange={(e) => setWho(e.target.value)} className="flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm">
          {Array.from({ length: 10 }, (_, i) => (
            <option key={i} value={`tes${i + 1}`}>
              tes{i + 1}@bidak.local{i === 0 ? " (admin)" : ""}
            </option>
          ))}
        </select>
        <button type="button" onClick={signIn} disabled={busy} className="rounded-lg bg-gold px-4 text-sm font-medium text-on-accent disabled:opacity-50">
          {busy ? "…" : "Masuk"}
        </button>
      </div>
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
