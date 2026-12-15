import { auth } from "@clerk/nextjs/server";

/**
 * The real identity check. Call it on the first line of every page, layout
 * and server action: proxy.ts only redirects early, and server actions are
 * public endpoints it can't be trusted to cover. `npm run check:auth`
 * enforces this for server actions and route handlers.
 *
 * Signed out, it redirects to sign in (and back here afterwards). It reads
 * the request, so callers render per request inside their Suspense boundary.
 *
 * Route handlers use requireUserIdOrNull() instead.
 */
export async function requireUserId(): Promise<string> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return userId;
}

/** The same check for route handlers, which answer 401 when this is null instead of redirecting. */
export async function requireUserIdOrNull(): Promise<string | null> {
  return (await auth()).userId;
}
