/** The profile page's reads from Clerk, which owns identity, teams and subscriptions. Nothing is stored. */
import { z } from "zod";
import { askClerk } from "@/lib/clerk-api";
import type { Member } from "@/lib/entitlements";
import { isTeam } from "@/lib/workspace";

const userSchema = z.object({
  fullName: z.string().nullable(),
  primaryEmailAddress: z.object({ emailAddress: z.string() }).nullable(),
  imageUrl: z.string(),
  hasImage: z.boolean(),
  passwordEnabled: z.boolean(),
  createdAt: z.number(),
  externalAccounts: z.array(z.object({ provider: z.string() })),
});

export type Profile = {
  /** Empty when they never gave one. */
  name: string;
  email: string;
  /** Null when they have no photo of their own. */
  photoUrl: string | null;
  hasPassword: boolean;
  joinedAt: Date;
  /** Such as "google". */
  connections: string[];
};

/** Who is signed in, as Clerk knows them. Null when Clerk can't answer. */
export async function getProfile(userId: string): Promise<Profile | null> {
  try {
    const user = userSchema.parse(await askClerk((clerk) => clerk.users.getUser(userId)));
    return {
      name: user.fullName ?? "",
      email: user.primaryEmailAddress?.emailAddress ?? "",
      photoUrl: user.hasImage ? user.imageUrl : null,
      hasPassword: user.passwordEnabled,
      joinedAt: new Date(user.createdAt),
      connections: user.externalAccounts.map((account) => account.provider.replace(/^oauth_/, "")),
    };
  } catch (error) {
    console.error("Couldn't read the user from Clerk.", error);
    return null;
  }
}

const subscriptionSchema = z.object({
  nextPayment: z.object({ date: z.number() }).nullish(),
  subscriptionItems: z.array(
    z.object({
      status: z.string(),
      plan: z.object({ slug: z.string() }).nullable(),
      periodEnd: z.number().nullable(),
      canceledAt: z.number().nullable(),
    }),
  ),
});

/** renews: the next payment. ends: the plan was cancelled and works until then. */
export type BillingDate = { kind: "renews" | "ends"; date: Date };

/** When the paid plan of what is open renews or ends. Null when it has no date or Clerk can't answer. */
export async function getBillingDate(member: Member): Promise<BillingDate | null> {
  const { plan } = member.entitlements;
  if (plan !== "pro" && plan !== "team") return null;
  try {
    const subscription = subscriptionSchema.parse(
      await askClerk((clerk) =>
        isTeam(member)
          ? clerk.billing.getOrganizationBillingSubscription(member.workspaceId)
          : clerk.billing.getUserBillingSubscription(member.userId),
      ),
    );
    const item = subscription.subscriptionItems.find((i) => i.plan?.slug === plan && i.status !== "ended");
    if (item?.canceledAt && item.periodEnd) return { kind: "ends", date: new Date(item.periodEnd) };
    const next = subscription.nextPayment?.date ?? item?.periodEnd;
    return next ? { kind: "renews", date: new Date(next) } : null;
  } catch (error) {
    console.error("Couldn't read the subscription from Clerk.", error);
    return null;
  }
}
