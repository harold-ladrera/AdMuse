import { auth } from "@clerk/nextjs/server";
import { toMember, type Member } from "@/lib/entitlements";
import { toCaller, type Caller } from "@/lib/workspace";

/**
 * The real identity checks. Call one on the first line of every page, layout
 * and server action: proxy.ts only redirects early, and server actions are
 * public endpoints it can't be trusted to cover. `npm run check:auth`
 * enforces this for server actions and route handlers.
 *
 * Signed out, they redirect to sign in (and back here afterwards). They read
 * the request, so callers render per request inside their Suspense boundary.
 *
 * Anything about chats uses requireCaller(), because chats belong to the
 * workspace open in the session. The organization comes from Clerk's signed
 * token, never from the browser's input.
 */
export async function requireCaller(): Promise<Caller> {
  const { userId, orgId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return toCaller(userId, orgId);
}

/**
 * The caller with what the open workspace's plan allows. For everything that
 * spends generations, or shows something a plan limits.
 */
export async function requireMember(): Promise<Member> {
  const { userId, orgId, orgRole, has, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return toMember(toCaller(userId, orgId), has, orgRole);
}

/** The same, for route handlers and public pages. Null when signed out. */
export async function requireMemberOrNull(): Promise<Member | null> {
  const { userId, orgId, orgRole, has } = await auth();
  return userId ? toMember(toCaller(userId, orgId), has, orgRole) : null;
}

/** For what belongs to the person alone, such as their uploads. */
export async function requireUserId(): Promise<string> {
  return (await requireCaller()).userId;
}

/** The same check for route handlers, which answer 401 when this is null instead of redirecting. */
export async function requireCallerOrNull(): Promise<Caller | null> {
  const { userId, orgId } = await auth();
  return userId ? toCaller(userId, orgId) : null;
}
