import { TeamsButton } from "@/components/account/teams-button";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { Button, ButtonLink } from "@/components/ui/button";
import { requireMemberOrNull } from "@/lib/auth";
import { SIGN_UP_URL } from "@/lib/auth-routes";
import type { PaidPlan } from "@/lib/entitlements";
import { PLANS } from "@/lib/plans";
import { isTeam } from "@/lib/workspace";

const PRICING_URL = "/pricing";
const VARIANTS = { pro: "action", team: "secondary" } as const;

/** Signed out, or while the session is read. Signing up comes back here. */
export function SignUpToBuy({ plan }: { plan: PaidPlan }) {
  return (
    <ButtonLink href={`${SIGN_UP_URL}?redirect_url=${encodeURIComponent(PRICING_URL)}`} variant={VARIANTS[plan]} size="lg">
      Get {PLANS[plan].name}
    </ButtonLink>
  );
}

/** A paid plan's button. Pro belongs to Personal and Team to a team, so what is open decides what it does. */
export async function PlanAction({ plan }: { plan: PaidPlan }) {
  const member = await requireMemberOrNull();
  if (!member) return <SignUpToBuy plan={plan} />;

  const look = { variant: VARIANTS[plan], size: "lg" } as const;
  const inTeam = isTeam(member);
  if (member.entitlements.plan === plan) {
    return (
      <Button {...look} disabled>
        {inTeam ? "Your team's plan" : "Your plan"}
      </Button>
    );
  }
  if (inTeam !== (plan === "team")) {
    return (
      <TeamsButton {...look} returnTo={PRICING_URL}>
        {inTeam ? "Switch to Personal" : "Choose a team"}
      </TeamsButton>
    );
  }
  if (!member.canBuy) {
    return (
      <Button {...look} disabled>
        Ask a team admin
      </Button>
    );
  }
  return <UpgradeButton plan={plan} {...look} />;
}
