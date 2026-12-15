import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

/** Tujuan redirect OAuth Google: tukar `code` menjadi sesi (cookie). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  // Error dari Supabase Auth (mis. email tidak ada di allowlist → trigger menolak insert user)
  const errorDescription = searchParams.get("error_description");
  if (errorDescription) {
    const reason = /database error saving new user/i.test(errorDescription) ? "not_allowed" : "auth_failed";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
