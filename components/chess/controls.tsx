import type { ReactNode } from "react";

export function NavBtn({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg py-3 text-lg text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-30 lg:py-2 lg:text-base"
    >
      {children}
    </button>
  );
}

export function ActionBtn({
  children,
  onClick,
  disabled,
  pressed,
  danger,
  wide,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  danger?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={`rounded-xl border px-3 py-3 text-left transition lg:py-2 disabled:opacity-40 ${wide ? "col-span-2" : ""} ${
        pressed ? "border-gold/60 bg-gold/10 text-gold-strong" : "border-line bg-surface-2 hover:border-muted"
      } ${danger ? "hover:border-danger/60 hover:text-danger" : ""}`}
    >
      {children}
    </button>
  );
}
