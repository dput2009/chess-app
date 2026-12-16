import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";
import { timeControlLabel } from "@/lib/online";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Undangan main" };

export default function JoinPage({ params }: PageProps<"/join/[code]">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
          <Invite params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Invite({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;

  const valid = /^[A-Za-z0-9]{8,16}$/.test(code);
  const { data: game } = valid
    ? await supabase
        .from("games")
        .select("id, status, white_id, black_id, base_ms, inc_ms, rematch_of, creator:profiles!games_created_by_fkey(display_name, avatar_url), white:profiles!games_white_id_fkey(display_name), black:profiles!games_black_id_fkey(display_name)")
        .eq("invite_code", code)
        .maybeSingle()
    : { data: null };

  if (!game) {
    return <Notice title="Tantangan tidak ditemukan" text="Tautan ini salah atau sudah tidak berlaku." />;
  }
  if (me && (game.white_id === me || game.black_id === me)) redirect(`/game/${game.id}`);
  if (game.status === "active" || game.status === "finished") {
    const name = (p: unknown) => (p as { display_name: string } | null)?.display_name ?? "Pemain";
    const live = game.status === "active";
    return (
      <Notice
        title={`${name(game.white)} vs ${name(game.black)}`}
        text={
          live
            ? "Tantangan ini sudah diterima dan game sedang berlangsung. Anda bisa menontonnya langsung."
            : "Game dari tantangan ini sudah selesai. Anda bisa melihat hasil dan langkahnya."
        }
        action={{ href: `/game/${game.id}`, label: live ? "Tonton live" : "Lihat game" }}
      />
    );
  }
  if (game.status !== "waiting") {
    return <Notice title="Tantangan sudah tidak tersedia" text="Tantangan ini dibatalkan atau sudah kedaluwarsa." />;
  }

  const creator = (game.creator as unknown as { display_name: string; avatar_url: string | null } | null) ?? null;
  const creatorColor = game.white_id ? "Putih" : "Hitam";
  const yourColor = game.white_id ? "Hitam" : "Putih";

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-2xl shadow-black/30">
      <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-ink text-3xl text-gold">♞</div>
      <p className="text-sm text-muted">{game.rematch_of ? "Ajakan rematch dari" : "Tantangan dari"}</p>
      <h1 className="mt-1 font-display text-2xl font-semibold">{creator?.display_name ?? "Pemain"}</h1>
      <dl className="my-6 grid grid-cols-2 gap-3 text-left text-sm">
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-xs text-muted">Kontrol waktu</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular">{timeControlLabel(game.base_ms, game.inc_ms)}</dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-xs text-muted">Anda bermain</dt>
          <dd className="mt-0.5 text-lg font-semibold">{yourColor}</dd>
        </div>
      </dl>
      <p className="mb-5 text-xs text-muted">
        {creator?.display_name ?? "Lawan"} bermain {creatorColor}. Jam mulai berjalan setelah kedua pemain melangkah.
      </p>
      <AcceptForm code={code} />
    </div>
  );
}

function Notice({ title, text, action }: { title: string; text: string; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-8 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted">{text}</p>
      <Link
        href={action?.href ?? "/challenge"}
        className="mt-6 inline-block rounded-xl bg-gold px-4 py-2.5 font-medium text-on-accent"
      >
        {action?.label ?? "Buat tantangan sendiri"}
      </Link>
    </div>
  );
}
