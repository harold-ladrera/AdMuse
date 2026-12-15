"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import type { Message, Variation } from "@/lib/data/studio-types";

const EVERY_MS = 2_000;
/** After a failed check, such as no network. */
const AFTER_ERROR_MS = 5_000;

const image = z.object({ src: z.string(), thumbSrc: z.string(), alt: z.string(), width: z.number(), height: z.number() });
const answerSchema = z.object({
  variations: z.array(
    z.discriminatedUnion("status", [
      z.object({ id: z.string(), status: z.enum(["queued", "running"]) }),
      z.object({
        id: z.string(),
        status: z.literal("succeeded"),
        image,
        downloadSrc: z.string(),
        version: z.number(),
        from: z.object({ id: z.string(), version: z.number() }).nullable(),
      }),
      z.object({ id: z.string(), status: z.literal("failed"), reason: z.string(), refunded: z.boolean() }),
    ]),
  ),
});

export const isLive = (variation: Variation) => variation.status === "queued" || variation.status === "running";

/**
 * The messages with their tiles kept up to date: while any tile of a message
 * is waiting or generating, it asks the server about that message every 2 s.
 */
export function useLiveVariations<M extends Message>(messages: M[]): M[] {
  const [fresh, setFresh] = useState<Record<string, Variation[]>>({});
  // New messages from the server are newer than anything we asked for before.
  const [seen, setSeen] = useState(messages);
  if (seen !== messages) {
    setSeen(messages);
    setFresh({});
  }

  const current = seen === messages ? messages.map((m) => (fresh[m.id] ? { ...m, variations: fresh[m.id] } : m)) : messages;
  const liveIds = current.filter((m) => m.variations.some(isLive)).map((m) => m.id).join();

  useEffect(() => {
    if (!liveIds) return;
    const controller = new AbortController();
    const timers = new Set<ReturnType<typeof setTimeout>>();

    function later(id: string, ms: number) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        void check(id);
      }, ms);
      timers.add(timer);
    }

    async function check(id: string) {
      try {
        const response = await fetch(`/api/messages/${id}/variations`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        });
        // Signed out (proxy.ts redirects to sign in), or the chat was deleted elsewhere. Asking again won't help.
        if (response.redirected || response.status === 401 || response.status === 404) return;
        if (!response.ok) throw new Error(`Status ${response.status}`);
        const { variations } = answerSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        setFresh((before) => ({ ...before, [id]: variations }));
        if (variations.some(isLive)) later(id, EVERY_MS);
      } catch {
        if (!controller.signal.aborted) later(id, AFTER_ERROR_MS);
      }
    }

    for (const id of liveIds.split(",")) later(id, EVERY_MS);
    return () => {
      controller.abort();
      for (const timer of timers) clearTimeout(timer);
    };
    // `messages` restarts it, so an answer from before a retry can't overwrite the retry.
  }, [liveIds, messages]);

  return current;
}
