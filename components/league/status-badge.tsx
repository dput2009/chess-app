import { LEAGUE_STATUS_LABEL, type LeagueStatus } from "@/lib/league/types";

export function StatusBadge({ status }: { status: LeagueStatus }) {
  const tone =
    status === "registration"
      ? "bg-gold/15 text-gold"
      : status === "active"
        ? "bg-ok/15 text-ok"
        : status === "pairing"
          ? "bg-surface-2 text-text"
          : "bg-surface-2 text-muted";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${tone}`}>{LEAGUE_STATUS_LABEL[status]}</span>;
}
