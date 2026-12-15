import { Suspense } from "react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveGames } from "@/components/live-games";

export const metadata: Metadata = { title: "Sedang live" };

export default function LivePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <AutoRefresh seconds={15} />
        <h1 className="font-display text-3xl font-semibold tracking-tight">Tonton game live</h1>
        <p className="mt-2 mb-8 text-muted">
          Game teman yang sedang berlangsung. Buka untuk menonton langkah secara langsung dan ikut berkomentar bila
          pembuat game mengizinkan.
        </p>
        <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-surface" />}>
          <LiveGames limit={50} compact={false} />
        </Suspense>
      </main>
    </>
  );
}
