import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { BOARD_THEME_BOOT_SCRIPT } from "@/lib/board-theme";
import { ShoutOverlay } from "@/components/shout-overlay";
import { UI_THEME_BOOT_SCRIPT } from "@/lib/ui-theme";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Bidak — catur bersama teman", template: "%s · Bidak" },
  description: "Main catur online dengan teman, lawan komputer, dan liga tertutup.",
  appleWebApp: { capable: true, title: "Bidak", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1115" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
      // data-theme & data-board-theme dipasang skrip di bawah sebelum hidrasi
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BOARD_THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <ShoutOverlay />
      </body>
    </html>
  );
}
