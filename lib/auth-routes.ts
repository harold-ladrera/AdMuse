/**
 * Where auth lives. proxy.ts and <ClerkProvider> both read this, so the
 * sign in URL and the public pages are written down once.
 */
export const SIGN_IN_URL = "/sign-in";
export const SIGN_UP_URL = "/sign-up";
export const AFTER_AUTH_URL = "/studio";
export const PROFILE_URL = "/profile";

/** Pages a signed-out visitor may open. Everything else redirects to sign in. */
export const PUBLIC_PATHS = [SIGN_IN_URL, SIGN_UP_URL, "/pricing"];

/** True for a public path and anything under it, such as /sign-in/factor-one. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
