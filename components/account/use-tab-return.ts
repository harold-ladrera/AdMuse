"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef } from "react";

/**
 * Runs when the user comes back to this tab. Each tab has its own open team,
 * but all tabs share one session cookie, which follows the focused tab. So it
 * first waits for a new token, which puts this tab's team back in the cookie.
 */
export function useTabReturn(onReturn: () => void, enabled = true) {
  const { getToken } = useAuth();
  const latest = useRef({ onReturn, getToken });
  useEffect(() => {
    latest.current = { onReturn, getToken };
  });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    async function back() {
      // Offline or signed out: the request itself finds out.
      await latest.current.getToken({ skipCache: true }).catch(() => null);
      if (!stopped) latest.current.onReturn();
    }
    window.addEventListener("focus", back);
    return () => {
      stopped = true;
      window.removeEventListener("focus", back);
    };
  }, [enabled]);
}
