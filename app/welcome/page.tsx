import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { safeNextPath } from "@/lib/safe-next";
import { getCurrentProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Menunggu undangan" };

const REASONS: Record<string, string> = {
  invalid_invite:
    "Tautan tantangan itu sudah tidak berlaku (sudah diterima, dibatalkan, atau lewat 1 jam sejak dibuat). Minta tautan baru dari teman Anda.",
  league_closed: "Pendaftaran liga ini sedang ditutup. Minta pengelola liga membukanya kembali, lalu tekan Cek lagi.",
  pending: "Akun Anda belum terdaftar di daftar admin dan pendaftaran umum sedang ditutup.",
  refresh: "Akun sudah aktif, tetapi sesi belum diperbarui. Silakan keluar lalu masuk lagi.",
};

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-md">
        <Logo className="mx-auto mb-6 size-14" />
        <Suspense fallback={<div className="h-48 rounded-2xl border border-line bg-surface" />}>
          <WelcomeBody searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function WelcomeBody({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const [profile, sp] = await Promise.all([getCurrentProfile(), searchParams]);
  const reason = typeof sp.reason === "string" ? REASONS[sp.reason] : undefined;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const retryHref = next === "/" ? "/auth/redeem" : `/auth/redeem?next=${encodeURIComponent(next)}`;

  if (profile?.status === "active") {
    return (
      <Card title="Akun Anda sudah aktif">
        <Link href="/" className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 font-medium text-on-accent hover:bg-gold-strong">
          Ke lobby
        </Link>
      </Card>
    );
  }

  if (profile?.status === "blocked") {
    return (
      <Card title="Akun diblokir">
        <p className="mt-2 text-sm text-muted">Akun ini diblokir oleh admin. Hubungi admin bila menurut Anda ini keliru.</p>
        <SignOut />
      </Card>
    );
  }

  return (
    <Card title={`Halo${profile ? `, ${profile.display_name}` : ""}! Akun Anda menunggu undangan`}>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Bidak hanya untuk teman yang diundang. Buka <b className="text-text">tautan tantangan</b> atau{" "}
        <b className="text-text">tautan liga</b> yang dibagikan teman Anda — akun langsung aktif.
      </p>
      {reason && <p className="mt-3 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">{reason}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <a href={retryHref} className="rounded-xl bg-gold px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-gold-strong">
          Cek lagi
        </a>
        <Link href="/profile" className="rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm hover:border-muted">
          Atur alias
        </Link>
      </div>
      <SignOut />
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children}
    </div>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post" className="mt-4">
      <button className="text-sm text-muted hover:text-text">Keluar</button>
    </form>
  );
}
