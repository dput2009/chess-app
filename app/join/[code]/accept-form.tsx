"use client";

import { useActionState } from "react";
import { acceptChallengeAction, type ActionState } from "@/app/challenge/actions";

export function AcceptForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(acceptChallengeAction, { error: null });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      {state.error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-gold px-4 py-3.5 font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-60"
      >
        {pending ? "Bergabung…" : "Terima tantangan"}
      </button>
    </form>
  );
}
