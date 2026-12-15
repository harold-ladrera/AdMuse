/**
 * Names of the people who sent prompts, read from Clerk when a team's chat is
 * shown. Clerk owns them, so they are cached for a short time and never stored.
 */
import { createClerkClient } from "@clerk/nextjs/server";
import { cacheLife } from "next/cache";
import { z } from "zod";

const TIMEOUT_MS = 3_000;
/** The most users one request to Clerk can return. */
const MAX_PEOPLE = 500;

const peopleSchema = z.array(
  z.object({
    id: z.string(),
    fullName: z.string().nullable(),
    primaryEmailAddress: z.object({ emailAddress: z.string() }).nullable(),
  }),
);

/** Each user's name, or their email when they have none. Deleted accounts are left out. Throws when Clerk can't answer. */
export async function fetchNames(userIds: string[]): Promise<Record<string, string>> {
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Clerk didn't answer within ${TIMEOUT_MS} ms.`)), TIMEOUT_MS);
  });
  try {
    const answer = await Promise.race([clerk.users.getUserList({ userId: userIds, limit: MAX_PEOPLE }), timeout]);
    const people = peopleSchema.parse(answer.data);
    return Object.fromEntries(people.map((p) => [p.id, p.fullName || p.primaryEmailAddress?.emailAddress || "Teammate"]));
  } finally {
    clearTimeout(timer);
  }
}

/** A failed answer throws, so it is never cached. */
async function cachedNames(userIds: string[]): Promise<Record<string, string>> {
  "use cache";
  cacheLife("minutes");
  return fetchNames(userIds);
}

/**
 * A function that names a sender. `userIds` must come from rows the caller may read.
 * The chat always opens: without an answer from Clerk everyone is "Teammate".
 */
export async function getSenderNames(
  userIds: string[],
  read: (ids: string[]) => Promise<Record<string, string>> = cachedNames,
): Promise<(userId: string) => string> {
  // Sorted, so the same people are one cache entry.
  const ids = [...new Set(userIds)].sort().slice(0, MAX_PEOPLE);
  if (ids.length === 0) return () => "Teammate";
  try {
    const names = await read(ids);
    return (userId) => names[userId] ?? "Former member";
  } catch (error) {
    console.error("Couldn't read names from Clerk.", error);
    return () => "Teammate";
  }
}
