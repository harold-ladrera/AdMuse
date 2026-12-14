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
 * Route handlers need a 401 instead of a redirect: add a variant with the
 * first one.
 */
export async function requireUserId(): Promise<string> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return userId;
}
