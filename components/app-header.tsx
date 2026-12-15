import Link from "next/link";
import { Suspense } from "react";
import { getCurrentProfile } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";

export function AppHeader() {
  return (
    <header className="border-b border-line/70 bg-ink/60 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="size-7" />
            <span className="font-display text-xl font-semibold tracking-tight">Bidak</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/" className="rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-surface hover:text-text">
              Main
            </Link>
            <Link href="/history" className="rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-surface hover:text-text">
              Riwayat
            </Link>
          </nav>
        </div>
        <Suspense fallback={<div className="h-8 w-28 animate-pulse rounded-full bg-surface" />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function UserMenu() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <div className="text-sm font-medium leading-tight">{profile.display_name}</div>
        <div className="text-xs text-muted">
          @{profile.username}
          {profile.role === "admin" && <span className="ml-1 text-gold">· admin</span>}
        </div>
      </div>
      {profile.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full border border-line" />
      ) : (
        <div className="grid size-8 place-items-center rounded-full bg-surface-2 text-sm">
          {profile.display_name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <form action="/auth/signout" method="post">
        <button className="rounded-lg px-2 py-1 text-xs text-muted transition hover:bg-surface hover:text-text">
          Keluar
        </button>
      </form>
    </div>
  );
}
