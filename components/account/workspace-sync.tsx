"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Asks the server again when Clerk has another workspace open than the one on
 * screen. Switching refreshes by itself, but after leaving a team, or being
 * removed from it, the team's chats would stay listed.
 */
export function WorkspaceSync({ shown }: { shown: string }) {
  const { isLoaded, userId, orgId, getToken } = useAuth();
  const router = useRouter();
  const open = orgId ?? userId;

  useEffect(() => {
    if (!isLoaded || !open || open === shown) return;
    let stopped = false;
    // A new token first, because the old one still names the other workspace.
    getToken({ skipCache: true })
      .catch(() => null)
      .then(() => {
        if (!stopped) router.refresh();
      });
    return () => {
      stopped = true;
    };
    // getToken changes between renders, and one try per change is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, open, shown]);

  return null;
}
