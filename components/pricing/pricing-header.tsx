import { unstable_rethrow } from "next/navigation";
import { AccountButton } from "@/components/account/account-button";
import { TopNav } from "@/components/ui/top-nav";
import { requireMemberOrNull } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import type { Usage } from "@/lib/data/studio-types";
import type { Member } from "@/lib/entitlements";

/** The header on a public page: usage and the account menu only when signed in. */
export async function PricingHeader() {
  const member = await requireMemberOrNull();
  if (!member) return <TopNav active="pricing" />;
  const usage = await readUsage(member);
  return <TopNav active="pricing" usage={usage} account={<AccountButton variant="avatar" />} />;
}

/** The plans must show even when the database doesn't answer, so a failed read only hides the pill. */
async function readUsage({ workspaceId, entitlements }: Member): Promise<Usage | undefined> {
  try {
    return await getUsage(workspaceId, entitlements);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Pricing: couldn't read usage", error);
    return undefined;
  }
}
