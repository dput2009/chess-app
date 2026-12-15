"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/online";
import { checkTimeControl, parseTimeKey } from "@/lib/time-control";

export type ActionState = { error: string | null };

export async function createChallengeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const key = String(formData.get("tc") ?? "");
  const tc =
    key === "custom"
      ? checkTimeControl(Number(formData.get("minutes") || NaN), Number(formData.get("increment") || NaN))
      : parseTimeKey(key);
  const color = String(formData.get("color") ?? "random");
  if ("error" in tc) return { error: tc.error };
  if (!["white", "black", "random"].includes(color)) return { error: "Pilihan warna tidak valid." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_challenge", {
    p_base_ms: tc.value.baseMs,
    p_inc_ms: tc.value.incMs,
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
