"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LEAGUE_TIME_CONTROLS, friendlyError } from "@/lib/online";
import { wibInputToIso } from "@/lib/league/time";

export type LeagueFormState = { error: string | null };

const int = (v: FormDataEntryValue | null, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== "" && v !== null ? Math.round(n) : def;
};

export async function createLeagueAction(_prev: LeagueFormState, form: FormData): Promise<LeagueFormState> {
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 3 || name.length > 60) return { error: "Nama liga 3–60 karakter." };
  const tc = LEAGUE_TIME_CONTROLS.find((t) => t.key === form.get("tc"));
  if (!tc) return { error: "Pilih kontrol waktu." };
  const mode = form.get("mode") === "session" ? "session" : "dated";
  const registrationUntil = wibInputToIso(String(form.get("registration_until") ?? ""));
  const firstRoundAt = wibInputToIso(String(form.get("first_round_at") ?? ""));
  if (!registrationUntil || !firstRoundAt) return { error: "Isi batas pendaftaran dan waktu ronde pertama." };
  if (Date.parse(firstRoundAt) < Date.parse(registrationUntil)) {
    return { error: "Ronde pertama harus setelah batas pendaftaran." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_league", {
    p_name: name,
    p_description: String(form.get("description") ?? "").trim() || null,
    p_base_ms: tc.base,
    p_inc_ms: tc.inc,
    p_schedule_mode: mode,
    p_registration_until: registrationUntil,
    p_first_round_at: firstRoundAt,
    p_round_interval_days: mode === "dated" ? int(form.get("interval_days"), 7) : null,
    p_double_round_robin: form.get("double") === "on",
    p_rounds_per_night: mode === "dated" ? int(form.get("rounds_per_night"), 1) : 1,
    p_session_break_min: int(form.get("break_min"), 3),
    p_open_before_min: int(form.get("open_before_min"), 15),
    p_grace_min: int(form.get("grace_min"), 10),
    p_max_players: int(form.get("max_players"), 16),
    p_join: form.get("join") === "on",
  });
  if (error || !data) return { error: friendlyError(error?.message) };
  redirect(`/league/${data}`);
}
