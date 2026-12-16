import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="max-w-sm text-center">
        <Logo className="mx-auto mb-6 size-14" />
        <p className="text-xs uppercase tracking-wider text-gold">404</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Halaman tidak ditemukan</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Tautannya salah, game-nya sudah lebih dari 7 hari dan bukan milik Anda, atau Anda tidak punya akses ke
          halaman ini.
        </p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-xl bg-gold px-5 py-2.5 font-medium text-on-accent transition hover:bg-gold-strong"
        >
          Ke beranda
        </Link>
      </div>
    </main>
  );
}
