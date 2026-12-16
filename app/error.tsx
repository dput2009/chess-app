"use client";

import Link from "next/link";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="max-w-sm text-center">
        <p className="text-xs uppercase tracking-wider text-danger">Terjadi kesalahan</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Halaman gagal dimuat</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Biasanya karena koneksi terputus sebentar. Coba lagi; bila tetap gagal, kirim kode di bawah ke admin.
        </p>
        <div className="mt-8 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-xl bg-gold px-5 py-2.5 font-medium text-on-accent transition hover:bg-gold-strong"
          >
            Coba lagi
          </button>
          <Link href="/" className="rounded-xl border border-line bg-surface-2 px-5 py-2.5 transition hover:border-muted">
            Ke beranda
          </Link>
        </div>
        {digest && <p className="mt-6 font-mono text-xs text-muted">Kode: {digest}</p>}
      </div>
    </main>
  );
}
