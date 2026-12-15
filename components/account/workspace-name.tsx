"use client";

import { useOrganization } from "@clerk/nextjs";
import { useHydrated } from "./use-hydrated";

/** The open team's name, or "Personal". Clerk owns it, so it is read in the browser and never copied. */
export function WorkspaceName() {
  const hydrated = useHydrated();
  const { isLoaded, organization } = useOrganization();
  if (!hydrated || !isLoaded) return <span aria-hidden>…</span>;
  return <>{organization?.name ?? "Personal"}</>;
}
