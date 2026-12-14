import { MessageSquareOff, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { StudioPanel } from "@/components/studio/studio-panel";

export default function ChatNotFound() {
  return (
    <StudioPanel className="flex-1">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <MessageSquareOff aria-hidden strokeWidth={1.75} className="size-8 text-ink-muted" />
        <h1 className="font-display text-h2 text-ink">This chat doesn&apos;t exist.</h1>
        <p className="max-w-sm text-body text-ink-muted">It may have been deleted, or the link is wrong.</p>
        <ButtonLink href="/studio" variant="secondary" icon={Plus}>
          New chat
        </ButtonLink>
      </div>
    </StudioPanel>
  );
}
