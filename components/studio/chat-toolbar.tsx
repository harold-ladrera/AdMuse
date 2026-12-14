import { Crop, Pencil, Plus, Sparkles } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";

type ChatToolbarProps = {
  /** Opens the resize choice in the preview. Leave out to hide Resize, Edit and New chat (empty state). */
  onResize?: () => void;
  canResize?: boolean;
};

/** The small buttons under the composer. Generate is the main action. */
export function ChatToolbar({ onResize, canResize = false }: ChatToolbarProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="action" size="sm" icon={Sparkles} disabled>
        Generate
      </Button>
      {onResize && (
        <>
          <Button variant="secondary" size="sm" icon={Pencil} disabled>
            Edit
          </Button>
          <Button variant="secondary" size="sm" icon={Crop} disabled={!canResize} onClick={onResize}>
            Resize
          </Button>
          <ButtonLink href="/studio" variant="secondary" size="sm" icon={Plus}>
            New chat
          </ButtonLink>
        </>
      )}
    </div>
  );
}
