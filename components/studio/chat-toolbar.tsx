import { Crop, Eraser, ImageIcon, Pencil, Plus, Sparkles, type LucideIcon } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { EDIT_ACTIONS, type EditAction } from "@/lib/actions/edits";

const PILLS: Record<EditAction, { icon: LucideIcon; label: string; send: string }> = {
  edit: { icon: Pencil, label: "Edit", send: "Edit ad" },
  background: { icon: ImageIcon, label: "Background", send: "Change background" },
  remove: { icon: Eraser, label: "Remove", send: "Remove it" },
};

type ChatToolbarProps = {
  /** Generate stays disabled without it. */
  onGenerate?: () => void;
  canGenerate?: boolean;
  generating?: boolean;
  /** The pill that is on, and what the main button does. Null makes new ads. */
  mode?: EditAction | null;
  onModeChange?: (mode: EditAction | null) => void;
  /** False without a finished ad to change. */
  canEdit?: boolean;
  /** Opens the resize choice in the preview. Leave out to hide everything but Generate (empty state). */
  onResize?: () => void;
  canResize?: boolean;
};

/** The small buttons under the composer. The first one sends, and the pills choose what sending does. */
export function ChatToolbar({
  onGenerate,
  canGenerate = false,
  generating,
  mode = null,
  onModeChange,
  canEdit = false,
  onResize,
  canResize = false,
}: ChatToolbarProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant="action"
        size="sm"
        icon={mode ? PILLS[mode].icon : Sparkles}
        disabled={!onGenerate || !canGenerate}
        loading={generating}
        onClick={onGenerate}
      >
        {mode ? PILLS[mode].send : "Generate"}
      </Button>
      {onResize && (
        <>
          {EDIT_ACTIONS.map((action) => (
            <Button
              key={action}
              variant={mode === action ? "ghost" : "secondary"}
              size="sm"
              icon={PILLS[action].icon}
              aria-pressed={mode === action}
              disabled={!canEdit}
              // The same border as the other pills, so turning it on doesn't move them.
              className={mode === action ? "border border-ink" : undefined}
              onClick={() => onModeChange?.(mode === action ? null : action)}
            >
              {PILLS[action].label}
            </Button>
          ))}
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
