import type { ReactNode } from "react";

/** Kepala halaman: kartu bergradasi emas dengan bidak samar di pojok. */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  icon,
  action,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  icon: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative mb-8 overflow-hidden rounded-3xl border border-line bg-surface">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(640px_240px_at_0%_0%,rgba(224,168,79,0.16),transparent_70%),radial-gradient(520px_260px_at_100%_100%,rgba(138,149,166,0.10),transparent_70%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -right-4 -top-12 select-none font-display text-[190px] leading-none text-white/[0.035]">
        {icon}
      </div>
      <div className="relative p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && <div className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-gold">{eyebrow}</div>}
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-2 max-w-2xl text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
        {children && <div className="mt-6">{children}</div>}
      </div>
    </section>
  );
}

export function StatTile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "ok" | "danger" | "gold" }) {
  const color = tone === "ok" ? "text-ok" : tone === "danger" ? "text-danger" : tone === "gold" ? "text-gold" : "text-text";
  return (
    <div className="rounded-xl border border-line/70 bg-ink/40 px-4 py-3 backdrop-blur">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`font-display text-2xl font-semibold tabular ${color}`}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-muted">{children}</h2>
      <span className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
      {action}
    </div>
  );
}
