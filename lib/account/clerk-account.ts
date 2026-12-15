/** What deleting an account asks of Clerk. Each call is safe to repeat. */
import { z } from "zod";
import { askClerk } from "@/lib/clerk-api";
import { PAID_PLANS } from "@/lib/entitlements";

const TIMEOUT_MS = 10_000;
const ADMIN = "org:admin";

const membershipsSchema = z.object({
  data: z.array(z.object({ role: z.string(), organization: z.object({ id: z.string(), name: z.string() }) })),
  totalCount: z.number(),
});

/** The names of the teams that would have no admin without this user. */
export async function findTeamsOnlyAdminOf(userId: string): Promise<string[]> {
  const teams: Array<{ id: string; name: string }> = [];
  for (let offset = 0, total = 1; offset < total; offset += 100) {
    const page = membershipsSchema.parse(
      await askClerk((clerk) => clerk.users.getOrganizationMembershipList({ userId, limit: 100, offset }), TIMEOUT_MS),
    );
    total = page.totalCount;
    teams.push(...page.data.filter(({ role }) => role === ADMIN).map(({ organization }) => organization));
  }
  const onlyAdminOf: string[] = [];
  for (const team of teams) {
    const admins = await askClerk(
      (clerk) => clerk.organizations.getOrganizationMembershipList({ organizationId: team.id, role: [ADMIN], limit: 2 }),
      TIMEOUT_MS,
    );
    if (z.array(z.unknown()).parse(admins.data).length < 2) onlyAdminOf.push(team.name);
  }
  return onlyAdminOf;
}

function isNotFound(error: unknown): boolean {
  return z.object({ status: z.literal(404) }).safeParse(error).success;
}

const itemsSchema = z.array(
  z.object({ id: z.string(), status: z.string(), plan: z.object({ slug: z.string() }).nullable() }),
);
const PERSONAL_PLANS = Object.entries(PAID_PLANS)
  .filter(([, { payer }]) => payer === "user")
  .map(([slug]) => slug);

/** Ends the person's own paid plan now, so nobody is charged for a deleted account. A team's plan isn't touched. */
export async function endPersonalPlan(userId: string): Promise<void> {
  let items: z.infer<typeof itemsSchema>;
  try {
    const subscription = await askClerk((clerk) => clerk.billing.getUserBillingSubscription(userId), TIMEOUT_MS);
    items = itemsSchema.parse(subscription.subscriptionItems);
  } catch (error) {
    if (isNotFound(error)) return;
    throw error;
  }
  // A cancelled plan has no more payments, so it can end with the user.
  const paid = items.filter(
    ({ status, plan }) => plan && PERSONAL_PLANS.includes(plan.slug) && ["active", "past_due", "upcoming"].includes(status),
  );
  for (const item of paid) {
    await askClerk((clerk) => clerk.billing.cancelSubscriptionItem(item.id, { endNow: true }), TIMEOUT_MS);
  }
}

/** Removes the sign in. Already gone counts as done. */
export async function deleteClerkUser(userId: string): Promise<void> {
  try {
    await askClerk((clerk) => clerk.users.deleteUser(userId), TIMEOUT_MS);
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
}
