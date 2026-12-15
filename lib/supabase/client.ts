"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Klien Supabase untuk komponen client. Aman memakai publishable key (dibatasi RLS). */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
