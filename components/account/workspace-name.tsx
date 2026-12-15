"use client";

import { useOrganization } from "@clerk/nextjs";

/** The open team's name, or "Personal". Clerk owns it, so it is read in the browser and never copied. */
export function WorkspaceName() {
  const { isLoaded, organization } = useOrganization();
  if (!isLoaded) return <span aria-hidden>…</span>;
  return <>{organization?.name ?? "Personal"}</>;
}
