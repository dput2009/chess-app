import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PATHS = ["/login", "/auth", "/api/health", "/tentang", "/robots.txt"];
/** Path yang boleh dibuka akun yang belum aktif. */
const PENDING_PATHS = ["/welcome", "/profile", "/auth", "/api", "/tentang"];
/** Tautan undangan: /join/<kode> (tantangan) atau /league/<uuid> (liga). */
const INVITE_PATH = /^\/(join\/[A-Za-z0-9]{6,32}|league\/[0-9a-f-]{36})$/i;

/**
 * Menyegarkan sesi Supabase di setiap request dan mengarahkan tamu ke /login.
 * Ini lapisan UX; otorisasi sebenarnya tetap di RLS database.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Jangan menaruh kode di antara createServerClient dan getClaims (rekomendasi @supabase/ssr).
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;

  // Jaring pengaman: bila redirectTo tidak ada di allowlist Supabase, Auth kembali ke Site URL
  // dengan ?code=… — teruskan ke route callback agar kode tetap ditukar menjadi sesi.
  if (pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isLoggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Akun belum aktif (klaim JWT app_metadata.member === false). Token lama tanpa klaim dianggap
  // anggota; RLS (profiles.status) tetap penjaga sebenarnya.
  const member = (data?.claims?.app_metadata as { member?: boolean } | undefined)?.member;
  if (isLoggedIn && member === false && !PENDING_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.search = "";
    if (INVITE_PATH.test(pathname)) {
      // Tautan tantangan / liga = undangan → tukarkan dulu, lalu kembali ke tautan ini.
      url.pathname = "/auth/redeem";
      url.searchParams.set("next", pathname);
    } else {
      url.pathname = "/welcome";
    }
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    // Semua path kecuali aset statis & file publik (stockfish, gambar, dsb.)
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|stockfish/|sounds/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|wasm|js|mp3|ogg|m4a|webmanifest)$).*)",
  ],
};
