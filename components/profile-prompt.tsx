import Link from "next/link";
import { getCurrentProfile } from "@/lib/supabase/server";

/** Lobby: ajak pemain mengatur alias bila belum pernah (nama Google dipakai sementara). */
export async function ProfilePrompt() {
  const profile = await getCurrentProfile();
  if (!profile || profile.profile_set_at) return null;
  return (
    <Link
      href="/profile"
      className="mb-6 flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 transition hover:bg-surface-2"
    >
      <span className="text-2xl" aria-hidden>
        🪪
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Atur alias Anda</div>
        <div className="text-sm text-muted">
          Saat ini tampil sebagai “{profile.display_name}” (@{profile.username}). Ganti dengan nama pilihan Anda.
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-gold px-3 py-1 text-sm font-medium text-on-accent">Atur</span>
    </Link>
  );
}
