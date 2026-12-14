import { Suspense } from "react";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireUserId } from "@/lib/auth";

/** /studio is a new chat: upload a product photo and describe the ad. */
export default function NewChatPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <NewChat />
    </Suspense>
  );
}

async function NewChat() {
  await requireUserId();
  return <EmptyStudio />;
}
