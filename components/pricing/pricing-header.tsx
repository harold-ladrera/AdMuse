import { unstable_rethrow } from "next/navigation";
import { AccountButton } from "@/components/account/account-button";
import { TopNav } from "@/components/ui/top-nav";
import { requireCallerOrNull } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";

/** The header on a public page: credits and the account menu only when signed in. */
export async function PricingHeader() {
  const caller = await requireCallerOrNull();
  if (!caller) return <TopNav active="pricing" />;
  const credits = await readCredits(caller.userId);
  return <TopNav active="pricing" credits={credits} account={<AccountButton variant="avatar" />} />;
}

/** The plans must show even when the database doesn't answer, so a failed read only hides the pill. */
async function readCredits(userId: string): Promise<number | undefined> {
  try {
    return (await getUsage(userId)).remaining;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Pricing: couldn't read usage", error);
    return undefined;
  }
}
