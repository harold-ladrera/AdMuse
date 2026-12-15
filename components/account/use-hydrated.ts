"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False on the server and in the first client render. Clerk's script can be
 * ready before React takes over the server's HTML, and what it adds then
 * doesn't match that HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
