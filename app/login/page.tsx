import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginPanel } from "./login-panel";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-10 text-center">
          <Logo className="mx-auto mb-5 size-16 drop-shadow-xl" />

          <h1 className="font-display text-4xl font-semibold tracking-tight">Bidak</h1>
          <p className="mt-2 text-sm text-muted">Catur online untuk lingkaran kecil kita.</p>
        </div>
        <Suspense fallback={<div className="h-28 rounded-2xl border border-line bg-surface" />}>
          <LoginPanel />
        </Suspense>
        <p className="mt-6 text-center text-xs leading-relaxed text-muted">
          Untuk teman yang diundang: masuk lewat tautan tantangan atau tautan liga dari anggota. Email Anda tidak
          ditampilkan ke pemain lain.
        </p>
        <p className="mt-3 text-center text-xs text-muted">
          <a href="/tentang" className="underline-offset-2 hover:text-text hover:underline">
            Tentang Bidak &amp; lisensi
          </a>
        </p>
      </div>
    </main>
  );
}
