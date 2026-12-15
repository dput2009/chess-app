import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { wibInputDaysFromNow } from "@/lib/league/time";
import { LeagueForm } from "./league-form";

export const metadata: Metadata = { title: "Buat liga" };

export default function NewLeaguePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-10">
        <Link href="/league" className="text-sm text-muted hover:text-text">
          ← Semua liga
        </Link>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Buat liga</h1>
        <p className="mt-2 mb-8 text-muted">
          Anda menjadi pengelola liga: membuka pendaftaran, mengacak jadwal, lalu mempublikasikannya.
        </p>
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" />}>
            <FormWithDefaults />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function FormWithDefaults() {
  await connection(); // nilai default bergantung pada waktu sekarang
  // default: daftar sampai 2 hari lagi 20.00 WIB, ronde pertama 3 hari lagi 20.00 WIB
  return (
    <LeagueForm
      defaults={{ registrationUntil: wibInputDaysFromNow(2, 20), firstRoundAt: wibInputDaysFromNow(3, 20) }}
    />
  );
}
