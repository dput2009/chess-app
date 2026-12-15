import { ImageResponse } from "next/og";

// Ikon layar utama iPhone/iPad (PNG 180×180) — tiga pion hitam, sama dengan app/icon.svg.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><g id="p"><circle cx="0" cy="-15" r="6.5"/><path d="M-7-8h14a1.8 1.8 0 0 1 0 3.6h-1.8c.5 6 2.8 10.5 6.3 14.4h-21c3.5-3.9 5.8-8.4 6.3-14.4h-1.8a1.8 1.8 0 0 1 0-3.6z"/><rect x="-12" y="9" width="24" height="5.5" rx="2"/></g></defs><rect width="64" height="64" fill="#e8e1d4"/><g fill="#14161b" stroke="#e8e1d4" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke"><use href="#p" transform="translate(17 38) scale(.78)"/><use href="#p" transform="translate(47 38) scale(.78)"/><use href="#p" transform="translate(32 36)"/></g></svg>`;

export default function AppleIcon() {
  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`data:image/svg+xml;utf8,${encodeURIComponent(SVG)}`} width={180} height={180} alt="" />,
    size,
  );
}
