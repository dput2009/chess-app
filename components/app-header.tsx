import Link from "next/link";
import { Suspense } from "react";
import { getCurrentProfile } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";

export function AppHeader() {
  return (
    <header className="border-b border-line/70 bg-ink/60 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-3 sm:px-4">
        <div className="flex items-center gap-3 sm:gap-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Bidak — beranda">
            <Logo className="size-8 sm:size-7" />
            <span className="hidden font-display text-xl font-semibold tracking-tight sm:inline">Bidak</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/" className="rounded-lg px-2.5 py-2.5 text-muted transition hover:bg-surface hover:text-text sm:py-1.5">
              Main
            </Link>
            <Link href="/league" className="rounded-lg px-2.5 py-2.5 text-muted transition hover:bg-surface hover:text-text sm:py-1.5">
              Liga
            </Link>
            <Link href="/live" className="rounded-lg px-2.5 py-2.5 text-muted transition hover:bg-surface hover:text-text sm:py-1.5">
              Live
            </Link>
            <Link href="/history" className="rounded-lg px-2.5 py-2.5 text-muted transition hover:bg-surface hover:text-text sm:py-1.5">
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
      {profile.role === "admin" && (
        <Link href="/admin" className="rounded-lg px-2 py-2.5 text-xs text-gold transition hover:bg-surface sm:py-1">
          Admin
        </Link>
      )}
      <Link href="/profile" title="Profil saya" className="flex items-center gap-3 rounded-lg">
        <div className="hidden text-right sm:block">
          <div className="text-sm font-medium leading-tight">{profile.display_name}</div>
          <div className="text-xs text-muted">@{profile.username}</div>
        </div>
        {profile.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full border border-line" />
        ) : (
          <div className="grid size-8 place-items-center rounded-full bg-surface-2 text-sm">
            {profile.display_name.slice(0, 1).toUpperCase()}
          </div>
        )}
      </Link>
      <form action="/auth/signout" method="post">
        <button className="rounded-lg px-2.5 py-2.5 text-xs text-muted transition hover:bg-surface hover:text-text sm:px-2 sm:py-1">
          Keluar
        </button>
      </form>
    </div>
  );
}
