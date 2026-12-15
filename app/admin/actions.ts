"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function setSignupModeAction(form: FormData) {
  const mode = form.get("mode") === "open" ? "open" : "invite";
  const supabase = await createClient();
  await supabase.rpc("admin_set_signup_mode", { p_mode: mode });
  refresh();
}

export async function setMemberStatusAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  const status = form.get("status") === "blocked" ? "blocked" : "active";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("admin_set_member_status", { p_user: id, p_status: status });
  refresh();
}
