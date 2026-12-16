import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveGames } from "@/components/live-games";
import { PageHero } from "@/components/ui/page-hero";

export const metadata: Metadata = { title: "Sedang live" };

export default function LivePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">
        <AutoRefresh seconds={15} />
        <PageHero
          eyebrow={
            <span className="inline-flex items-center gap-2">
              <span className="size-2 animate-pulse rounded-full bg-danger" /> Langsung
            </span>
          }
          title="Tonton game live"
          subtitle="Game teman yang sedang berlangsung. Buka untuk menonton langkah secara langsung dan ikut berkomentar bila pembuat game mengizinkan."
          icon="♞"
          action={
            <Link href="/challenge" className="rounded-xl border border-line bg-ink/40 px-5 py-3 font-semibold transition hover:border-gold/60">
              ♞ Main sendiri
            </Link>
          }
        />
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-surface" />
              ))}
            </div>
          }
        >
          <LiveGames limit={50} compact={false} />
        </Suspense>
      </main>
    </>
  );
}
