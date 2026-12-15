/**
 * npm run check:plans
 *
 * Proves that Clerk Billing sells what lib/plans.ts advertises: the same
 * prices, payers and features. Also that Clerk's own "Delete account" is off,
 * because it would skip lib/account/delete.ts and leave every file behind. It only reads. Run it again after changing a
 * price in either place, and against production before launch.
 */
import "dotenv/config";
import { z } from "zod";
import { fetchClerkPlans } from "../lib/billing/plan-ids";
import { FEATURES, PAID_PLANS, type PaidPlan } from "../lib/entitlements";
import { PLANS } from "../lib/plans";

/** The instance's public settings, which Clerk's account window follows. The flag on a user from the Backend API doesn't. */
async function canDeleteSelf(): Promise<boolean> {
  const key = z.string().parse(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const host = Buffer.from(key.split("_")[2], "base64").toString().replace(/\$$/, "");
  const response = await fetch(`https://${host}/v1/environment`, { signal: AbortSignal.timeout(10_000) });
  const settings = z.object({ user_settings: z.object({ actions: z.object({ delete_self: z.boolean() }) }) });
  return settings.parse(await response.json()).user_settings.actions.delete_self;
}

async function main() {
  const inClerk = await fetchClerkPlans();
  let failures = 0;
  for (const key of Object.keys(PAID_PLANS) as PaidPlan[]) {
    const plan = PLANS[key];
    const want = {
      payer: PAID_PLANS[key].payer,
      cents: plan.monthlyPriceUsd * 100,
      currency: "usd",
      monthly: true,
      features: FEATURES.filter(
        (feature) =>
          ({ four_variations: plan.variations === 4, hd_download: plan.hdDownload, full_history: plan.fullHistory })[feature],
      )
        .toSorted()
        .join(),
    };
    const found = inClerk.find((p) => p.slug === key);
    const got = found && {
      payer: found.forPayerType,
      cents: found.fee?.amount,
      currency: found.fee?.currency.toLowerCase(),
      monthly: found.isRecurring,
      features: found.features.map((f) => f.slug).toSorted().join(),
    };
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    console.log(`  ${ok ? "✓" : "✗"} ${key}: ${ok ? JSON.stringify(got) : `Clerk has ${JSON.stringify(got)}, lib/plans.ts wants ${JSON.stringify(want)}`}`);
  }
  const deleteSelf = await canDeleteSelf();
  if (deleteSelf) failures++;
  console.log(
    deleteSelf
      ? '  ✗ Clerk lets users delete themselves. Turn off "Allow users to delete their accounts" in its dashboard'
      : "  ✓ only our own page can delete an account",
  );
  console.log(failures === 0 ? "\ncheck:plans passed." : `\ncheck:plans failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
