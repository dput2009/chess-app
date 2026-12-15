import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { ChallengeForm } from "./challenge-form";

export const metadata: Metadata = { title: "Tantang teman" };

export default function ChallengePage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Tantang teman</h1>
        <p className="mt-2 mb-8 text-muted">Atur permainan, lalu bagikan tautannya.</p>
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <ChallengeForm />
        </div>
      </main>
    </>
  );
}
