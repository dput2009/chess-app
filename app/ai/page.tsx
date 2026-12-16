import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { AiGame } from "@/components/chess/ai-game";
import { getMyActiveGameId } from "@/lib/active-game";
import { getCurrentProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lawan komputer" };

export default function AiPage() {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <Suspense fallback={<p className="px-4 py-10 text-center text-sm text-muted">Memuat…</p>}>
          <AiGate />
        </Suspense>
      </main>
    </>
  );
}

/** Fair-play: engine tidak tersedia selama pemain punya game online yang sedang berjalan. */
async function AiGate() {
  const [activeId, profile] = await Promise.all([getMyActiveGameId(), getCurrentProfile()]);
  if (!profile) return null;

  if (activeId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border border-gold/60 bg-gold/10 p-6">
          <h1 className="text-lg font-semibold">Anda sedang bermain online</h1>
          <p className="mt-2 text-sm text-muted">
            Demi fair-play, lawan komputer (engine) tidak bisa dibuka selama Anda punya game online yang sedang
            berjalan. Selesaikan game tersebut dulu.
          </p>
          <Link
            href={`/game/${activeId}`}
            className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 font-medium text-on-accent hover:bg-gold-strong"
          >
            Kembali ke game
          </Link>
        </div>
      </div>
    );
  }

  return <AiGame playerName={profile.display_name} />;
}
