import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";

/** Klien Supabase untuk Server Component / Route Handler. Buat baru per request. */
export async function createClient() {
  const cookieStore = await cookies();
  // supabase-js membaca Date.now() (cek kedaluwarsa JWT) — keluarkan dari prerender.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Dipanggil dari Server Component (tidak bisa set cookie) — proxy.ts yang menyegarkan sesi.
          }
        },
      },
    },
  );
}

/** Profil pemain. Email sengaja tidak ada: kolom itu tidak bisa dibaca dari aplikasi (privasi). */
export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: "admin" | "player";
  status: "active" | "pending" | "blocked";
  profile_set_at: string | null;
};

/** Profil pengguna yang sedang login, atau null. Di-cache per request (header + halaman). */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, role, status, profile_set_at")
    .eq("id", userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
});
