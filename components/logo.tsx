/** Logo Bidak: tiga pion hitam di atas petak gading. Sama dengan app/icon.svg. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Bidak">
      <defs>
        <g id="bidak-pawn">
          <circle cx="0" cy="-15" r="6.5" />
          <path d="M-7-8h14a1.8 1.8 0 0 1 0 3.6h-1.8c.5 6 2.8 10.5 6.3 14.4h-21c3.5-3.9 5.8-8.4 6.3-14.4h-1.8a1.8 1.8 0 0 1 0-3.6z" />
          <rect x="-12" y="9" width="24" height="5.5" rx="2" />
        </g>
      </defs>
      <rect width="64" height="64" rx="14" fill="#e8e1d4" />
      <g fill="#14161b" stroke="#e8e1d4" strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke">
        <use href="#bidak-pawn" transform="translate(17 38) scale(.78)" />
        <use href="#bidak-pawn" transform="translate(47 38) scale(.78)" />
        <use href="#bidak-pawn" transform="translate(32 36)" />
      </g>
    </svg>
  );
}
