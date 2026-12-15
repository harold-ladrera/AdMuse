"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useTabReturn } from "@/components/account/use-tab-return";
import type { Message, Variation } from "@/lib/data/studio-types";
import { HEADLINE_POSITIONS } from "@/lib/headline";

const EVERY_MS = 2_000;
/** After a failed check, such as no network. */
const AFTER_ERROR_MS = 5_000;

const image = z.object({ src: z.string(), thumbSrc: z.string(), alt: z.string(), width: z.number(), height: z.number() });
const view = z.object({ src: z.string(), downloadSrc: z.string(), width: z.number(), height: z.number() });
const ids = { id: z.string(), wideOf: z.string().nullable() };
const answerSchema = z.object({
  variations: z.array(
    z.discriminatedUnion("status", [
      z.object({ ...ids, status: z.enum(["queued", "running"]) }),
      z.object({
        ...ids,
        status: z.literal("succeeded"),
        image,
        original: view,
        crops: z.object({ "1:1": view, "4:5": view }).nullable(),
        headline: z.object({ text: z.string(), position: z.enum(HEADLINE_POSITIONS) }).nullable(),
        version: z.number(),
        from: z.object({ id: z.string(), version: z.number() }).nullable(),
      }),
      z.object({ ...ids, status: z.literal("failed"), reason: z.string(), refunded: z.boolean() }),
    ]),
  ),
});

export const isLive = (variation: Variation) => variation.status === "queued" || variation.status === "running";

/**
 * The messages with their tiles kept up to date: while any tile of a message
 * is waiting or generating, it asks the server about that message every 2 s.
 * A message the server won't show is asked about again when the user returns:
 * while another tab has another team open, this tab's chats are not found.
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

  const askAgain = useRef(() => {});
  useTabReturn(() => askAgain.current(), liveIds !== "");

  useEffect(() => {
    if (!liveIds) return;
    const controller = new AbortController();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const refused = new Set<string>();
    askAgain.current = () => {
      for (const id of refused) later(id, 0);
      refused.clear();
    };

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
        // Signed out (proxy.ts redirects to sign in), deleted, or another team is open in the focused tab.
        if (response.redirected || response.status === 401 || response.status === 404) {
          refused.add(id);
          return;
        }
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
      askAgain.current = () => {};
      for (const timer of timers) clearTimeout(timer);
    };
    // `messages` restarts it, so an answer from before a retry can't overwrite the retry.
  }, [liveIds, messages]);

  return current;
}
