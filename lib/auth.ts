import { connection } from "next/server";

const SAMPLE_USER_ID = "sample-user";

/**
 * STUB until the auth plan. Returns the sample user so the studio can read
 * sample data. The auth plan replaces the body with Clerk's auth() and a
 * redirect to /sign-in. Never ship real data behind this stub.
 *
 * It awaits connection() first, like a real cookie read would, so every
 * page that calls it renders per request inside its Suspense boundary.
 */
export async function requireUserId(): Promise<string> {
  await connection();
  return SAMPLE_USER_ID;
}
