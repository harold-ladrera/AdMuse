import { Suspense } from "react";
import { WorkspaceUpgrade } from "@/components/billing/workspace-upgrade";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireMember } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import { isTeam } from "@/lib/workspace";

/** Seconds. Ads are made in after(), within the action's own request. */
export const maxDuration = 120;

/** /studio is a new chat: upload a product photo and describe the ad. */
export default function NewChatPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <NewChat />
    </Suspense>
  );
}

async function NewChat() {
  const member = await requireMember();
  const usage = await getUsage(member.workspaceId, member.entitlements);
  // A new key after a switch, so a draft never follows the user into a team.
  return (
    <EmptyStudio
      key={member.workspaceId}
      workspaceId={member.workspaceId}
      inTeam={isTeam(member)}
      usage={usage}
      maxVariations={member.entitlements.maxVariations}
      upgrade={member.canBuy && <WorkspaceUpgrade plan={member.entitlements.plan} />}
    />
  );
}
