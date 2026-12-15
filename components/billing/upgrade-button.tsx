import { Button, type ButtonProps } from "@/components/ui/button";
import { getPlanId } from "@/lib/billing/plan-ids";
import { PAID_PLANS, type PaidPlan } from "@/lib/entitlements";
import { PLANS } from "@/lib/plans";
import { CheckoutButton } from "./checkout-button";

type UpgradeButtonProps = Pick<ButtonProps, "variant" | "size"> & { plan: PaidPlan };

/** "Upgrade to Pro". Show it only to someone who may buy this plan for what is open now. */
export async function UpgradeButton({ plan, ...look }: UpgradeButtonProps) {
  const planId = await getPlanId(plan);
  if (!planId) {
    return (
      <Button {...look} disabled>
        Try again in a moment
      </Button>
    );
  }
  return (
    <CheckoutButton planId={planId} payer={PAID_PLANS[plan].payer} {...look}>
      Upgrade to {PLANS[plan].name}
    </CheckoutButton>
  );
}
