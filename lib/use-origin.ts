"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** window.location.origin setelah hidrasi; "" saat SSR (hindari hydration mismatch). */
export function useOrigin(): string {
  return useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
}
