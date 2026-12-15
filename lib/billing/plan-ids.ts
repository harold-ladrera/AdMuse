/** Clerk's ids of the paid plans. Its checkout needs the id, and we only know the key. */
import { cacheLife } from "next/cache";
import { z } from "zod";
import { askClerk } from "@/lib/clerk-api";
import { PAID_PLANS, type PaidPlan } from "@/lib/entitlements";

const plansSchema = z.array(
  z.object({
    id: z.string(),
    slug: z.string(),
    forPayerType: z.enum(["user", "org"]),
    isRecurring: z.boolean(),
    fee: z.object({ amount: z.number(), currency: z.string() }).nullable(),
    features: z.array(z.object({ slug: z.string() })),
  }),
);

export type ClerkPlan = z.infer<typeof plansSchema>[number];

/** Every plan in Clerk Billing. Throws when Clerk can't answer. */
export async function fetchClerkPlans(): Promise<ClerkPlan[]> {
  const answers = await Promise.all(
    (["user", "org"] as const).map((payerType) =>
      askClerk((clerk) => clerk.billing.getPlanList({ payerType, limit: 100 })),
    ),
  );
  return plansSchema.parse(answers.flatMap((answer) => answer.data));
}

/** A failed answer throws, so it is never cached. */
async function cachedPlanId(plan: PaidPlan): Promise<string> {
  "use cache";
  cacheLife("minutes");
  const found = (await fetchClerkPlans()).find((p) => p.slug === plan && p.forPayerType === PAID_PLANS[plan].payer);
  if (!found) throw new Error(`Clerk Billing has no "${plan}" plan.`);
  return found.id;
}

/** Null when Clerk can't answer, so a page can still show its prices. */
export async function getPlanId(plan: PaidPlan): Promise<string | null> {
  try {
    return await cachedPlanId(plan);
  } catch (error) {
    console.error(`Couldn't read the ${plan} plan from Clerk.`, error);
    return null;
  }
}
