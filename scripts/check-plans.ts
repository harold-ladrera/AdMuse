/**
 * npm run check:plans
 *
 * Proves that Clerk Billing sells what lib/plans.ts advertises: the same
 * prices, payers and features. It only reads. Run it again after changing a
 * price in either place, and against production before launch.
 */
import "dotenv/config";
import { fetchClerkPlans } from "../lib/billing/plan-ids";
import { FEATURES, PAID_PLANS, type PaidPlan } from "../lib/entitlements";
import { PLANS } from "../lib/plans";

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
  console.log(failures === 0 ? "\ncheck:plans passed." : `\ncheck:plans failed: ${failures} plan(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
