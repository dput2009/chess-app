/** Hanya izinkan redirect ke path internal (cegah open redirect, mis. next=//evil.com). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
