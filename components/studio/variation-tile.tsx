import { Clock, LoaderCircle, TriangleAlert, type LucideIcon } from "lucide-react";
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
  className?: string;
};

/** A variation that isn't done: waiting, generating or failed. It can't be chosen. */
export function VariationTile({ variation, number, className }: VariationTileProps) {
  const look = looks[variation.status];
  const Icon = look.icon;
  const refunded = variation.status === "failed" && variation.refunded;

  return (
    <div
      role="img"
      aria-label={`Variation ${number}, ${look.label.toLowerCase()}${refunded ? ", credit refunded" : ""}`}
      title={variation.status === "failed" ? variation.reason : undefined}
      className={cx("flex flex-col items-center justify-center gap-2 rounded-lg p-2 text-center", look.box, className)}
    >
      <Icon aria-hidden strokeWidth={1.75} className={cx("size-6", look.iconClass)} />
      <span className="font-mono text-caption uppercase text-ink">{look.label}</span>
      {refunded && <span className="text-caption text-ink-muted">Credit refunded</span>}
    </div>
  );
}
