import { Suspense } from "react";
import type { ButtonSize } from "@/components/ui/button";
import type { PlanKey } from "@/lib/entitlements";
import { UpgradeButton } from "./upgrade-button";

/** The button for the plan that what is open doesn't have yet. Nothing when it is already paid. */
export function WorkspaceUpgrade({ plan, size = "sm" }: { plan: PlanKey; size?: ButtonSize }) {
  if (plan === "pro" || plan === "team") return null;
  return (
    <Suspense>
      <UpgradeButton plan={plan === "free" ? "pro" : "team"} variant="action" size={size} />
    </Suspense>
  );
}
