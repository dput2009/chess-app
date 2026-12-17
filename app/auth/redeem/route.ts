import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

/**
 * Tukar undangan untuk akun yang belum aktif, lalu perbarui sesi (JWT baru berisi member=true).
 *   /auth/redeem?next=/join/<kode>     → undangan tantangan
 *   /auth/redeem?next=/league/<uuid>   → undangan liga
 *   /auth/redeem                       → cek ulang (allowlist admin / mode terbuka)
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const join = /^\/join\/([A-Za-z0-9]{6,32})$/.exec(next);
  const league = /^\/league\/([0-9a-f-]{36})$/i.exec(next);
  const [kind, ref] = join ? ["challenge", join[1]] : league ? ["league", league[1]] : ["check", null];

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent(next)}`);

  let { data: status, error } = await supabase.rpc("redeem_invite", { p_kind: kind, p_ref: ref });
  if (!error && status === "pending" && kind !== "check") {
    // Tautannya tidak berlaku, tetapi admin mungkin sudah mengizinkan akun ini.
    ({ data: status, error } = await supabase.rpc("redeem_invite", { p_kind: "check", p_ref: null }));
  }
  if (error || status !== "active") {
    const reason = status === "blocked" ? "blocked" : kind === "check" ? "pending" : kind === "league" ? "league_closed" : "invalid_invite";
    // tautannya ikut dibawa supaya "Cek lagi" mencoba undangan yang sama
    const retry = kind === "check" ? "" : `&next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(`${origin}/welcome?reason=${reason}${retry}`);
  }

  // Sesi baru supaya klaim member di JWT ikut berubah (proxy membaca klaim ini).
  const { data: refreshed } = await supabase.auth.refreshSession();
  const member = (refreshed.session?.user.app_metadata as { member?: boolean } | undefined)?.member;
  if (member !== true) return NextResponse.redirect(`${origin}/welcome?reason=refresh`);
  return NextResponse.redirect(`${origin}${next}`);
}
