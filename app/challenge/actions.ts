"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TIME_CONTROLS, friendlyError } from "@/lib/online";

export type ActionState = { error: string | null };

export async function createChallengeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const tc = TIME_CONTROLS.find((t) => t.key === formData.get("tc"));
  const color = String(formData.get("color") ?? "random");
  if (!tc) return { error: "Pilih kontrol waktu." };
  if (!["white", "black", "random"].includes(color)) return { error: "Pilihan warna tidak valid." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_challenge", {
    p_base_ms: tc.base,
    p_inc_ms: tc.inc,
    p_color: color,
  });
  if (error || !data) return { error: friendlyError(error?.message) };
  if (formData.get("comments") !== "on") {
    await supabase.rpc("set_game_comments", { p_game_id: data, p_enabled: false });
  }
  redirect(`/game/${data}`);
}

export async function acceptChallengeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const code = String(formData.get("code") ?? "");
  if (!/^[A-Za-z0-9]{8,16}$/.test(code)) return { error: friendlyError("CHALLENGE_NOT_FOUND") };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_challenge", { p_code: code });
  if (error || !data) return { error: friendlyError(error?.message) };
  redirect(`/game/${data}`);
}
