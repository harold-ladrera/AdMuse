import { Clock, LoaderCircle, RotateCcw, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import type { Variation } from "@/lib/data/studio-types";

type PendingOrFailed = Exclude<Variation, { status: "succeeded" }>;

const looks: Record<PendingOrFailed["status"], { icon: LucideIcon; label: string; box: string; iconClass: string }> = {
  queued: { icon: Clock, label: "Waiting", box: "bg-mist", iconClass: "text-ink-muted" },
  running: {
    icon: LoaderCircle,
    label: "Generating",
    box: "animate-pulse bg-mint-soft motion-reduce:animate-none",
    iconClass: "animate-spin text-teal-strong motion-reduce:animate-none",
  },
  failed: { icon: TriangleAlert, label: "Failed", box: "border border-line-soft bg-surface", iconClass: "text-danger" },
};

type VariationTileProps = {
  variation: PendingOrFailed;
  /** 1-based, for the accessible name: "Variation 2, generating". */
  number: number;
  /** Shows Try again on a failed tile. */
  onRetry?: (id: string) => void;
  retrying?: boolean;
};

/**
 * A variation that isn't done: waiting, generating or failed. It can't be
 * chosen. It is at least square, and grows when a failure needs more room.
 */
export function VariationTile({ variation, number, onRetry, retrying = false }: VariationTileProps) {
  const look = looks[variation.status];
  const Icon = look.icon;

  return (
    <div
      role="group"
      aria-label={`Variation ${number}, ${look.label.toLowerCase()}`}
      className={cx(
        "flex min-h-full w-full flex-col items-center justify-center gap-2 rounded-lg p-3 text-center",
        variation.status !== "failed" && "aspect-square",
        look.box,
      )}
    >
      <Icon aria-hidden strokeWidth={1.75} className={cx("size-6 shrink-0", look.iconClass)} />
      <span className="font-mono text-caption uppercase text-ink">{look.label}</span>
      {variation.status === "failed" && (
        <>
          <span className="text-caption text-ink-muted">{variation.reason}</span>
          {variation.refunded && <span className="text-caption text-ink-muted">Generation returned</span>}
          {onRetry && (
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              loading={retrying}
              aria-label={`Try again, variation ${number}`}
              // Two tiles share a phone's width, so only the words fit.
              className="max-sm:px-2 max-sm:[&_svg]:hidden"
              onClick={() => onRetry(variation.id)}
            >
              Try again
            </Button>
          )}
        </>
      )}
    </div>
  );
}
