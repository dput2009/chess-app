import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginPanel } from "./login-panel";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-10 text-center">
          <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl border border-line bg-surface text-3xl text-gold">
            ♞
          </div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">Bidak</h1>
          <p className="mt-2 text-sm text-muted">Catur online untuk lingkaran kecil kita.</p>
        </div>
        <Suspense fallback={<div className="h-28 rounded-2xl border border-line bg-surface" />}>
          <LoginPanel />
        </Suspense>
        <p className="mt-6 text-center text-xs leading-relaxed text-muted">
          Akses hanya untuk email yang sudah diundang. Minta admin menambahkan email Anda.
        </p>
      </div>
    </main>
  );
}
