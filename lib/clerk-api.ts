import { createClerkClient } from "@clerk/nextjs/server";

const TIMEOUT_MS = 3_000;

/**
 * Asks Clerk's Backend API something, and throws when it doesn't answer in time. A call that
 * timed out may still have worked, so only send what is safe to repeat: reads and deletes.
 */
export async function askClerk<T>(
  ask: (clerk: ReturnType<typeof createClerkClient>) => Promise<T>,
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Clerk didn't answer within ${timeoutMs} ms.`)), timeoutMs);
  });
  try {
    return await Promise.race([ask(clerk), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
