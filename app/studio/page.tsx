import { Suspense } from "react";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireCaller } from "@/lib/auth";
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
  const caller = await requireCaller();
  // A new key after a switch, so a draft never follows the user into a team.
  return <EmptyStudio key={caller.workspaceId} workspaceId={caller.workspaceId} inTeam={isTeam(caller)} />;
}
