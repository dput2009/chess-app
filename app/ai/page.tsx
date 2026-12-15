import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { AiGame } from "@/components/chess/ai-game";
import { createClient, getCurrentProfile } from "@/lib/supabase/server";
import { isoFromNow } from "@/lib/league/time";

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

/**
 * Fair-play: engine tidak tersedia selama pemain punya game online yang sedang berjalan.
 * Hanya game dengan aktivitas 3 jam terakhir yang dihitung, supaya game yang ditinggal
 * (tidak pernah diklaim habis waktu) tidak mengunci halaman ini selamanya.
 */
async function AiGate() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;

  const since = isoFromNow(-3);
  const [{ data: active }, profile] = await Promise.all([
    supabase
      .from("games")
      .select("id")
      .eq("status", "active")
      .or(`white_id.eq.${me},black_id.eq.${me}`)
      .or(`last_move_at.gte.${since},and(last_move_at.is.null,started_at.gte.${since})`)
      .limit(1),
    getCurrentProfile(),
  ]);

  if (active && active.length > 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border border-gold/60 bg-gold/10 p-6">
          <h1 className="text-lg font-semibold">Anda sedang bermain online</h1>
          <p className="mt-2 text-sm text-muted">
            Demi fair-play, lawan komputer (engine) tidak bisa dibuka selama Anda punya game online yang sedang
            berjalan. Selesaikan game tersebut dulu.
          </p>
          <Link
            href={`/game/${active[0].id}`}
            className="mt-4 inline-block rounded-xl bg-gold px-4 py-2.5 font-medium text-ink hover:bg-gold-strong"
          >
            Kembali ke game
          </Link>
        </div>
      </div>
    );
  }

  return <AiGame playerName={profile?.display_name ?? "Anda"} />;
}
