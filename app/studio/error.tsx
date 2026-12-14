"use client";

import { LoadError } from "@/components/studio/load-error";
import { StudioPanel } from "@/components/studio/studio-panel";

/** A failed read inside the studio (a chat or the empty state). The chat list stays. */
export default function StudioError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <StudioPanel className="flex-1">
      <LoadError title="Couldn't load this chat" error={error} retry={retry} />
    </StudioPanel>
  );
}
