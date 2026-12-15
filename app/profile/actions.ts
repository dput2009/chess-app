"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/online";

export type ProfileFormState = { error: string | null; saved: boolean };

export async function saveProfileAction(_prev: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", {
    p_display_name: String(form.get("display_name") ?? ""),
    p_username: String(form.get("username") ?? ""),
  });
  if (error) return { error: friendlyError(error.message), saved: false };
  refresh(); // perbarui header (nama & username) di halaman ini
  return { error: null, saved: true };
}
