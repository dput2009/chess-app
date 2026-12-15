import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { LocalGame } from "@/components/chess/local-game";

export const metadata: Metadata = { title: "Satu layar" };

export default function LocalPlayPage() {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <LocalGame />
      </main>
    </>
  );
}
