import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  // scope "local": hanya keluar di perangkat ini. Default "global" mencabut sesi di SEMUA
  // perangkat, sehingga game yang sedang dimainkan di perangkat lain ikut terputus (bug 15-Des-2026).
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(`${request.nextUrl.origin}/login`, { status: 303 });
}
