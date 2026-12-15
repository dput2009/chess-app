import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { getCurrentProfile } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profil saya" };

export default function ProfilePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Profil saya</h1>
        <p className="mt-2 text-sm text-muted">
          Alias dan username inilah yang dilihat pemain lain. Email Anda tidak pernah ditampilkan.
        </p>
        <Suspense fallback={<div className="mt-8 h-64 rounded-2xl border border-line bg-surface" />}>
          <ProfileBody />
        </Suspense>
      </main>
    </>
  );
}

async function ProfileBody() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <ProfileForm
      initial={{ display_name: profile.display_name, username: profile.username }}
      firstTime={!profile.profile_set_at}
      pending={profile.status !== "active"}
    />
  );
}
