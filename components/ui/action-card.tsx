import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx, focusRing } from "./cx";

type ActionCardProps = ComponentProps<typeof Link> & {
  icon: LucideIcon;
  title: string;
  description: string;
};

/** A card that is one link: an icon tile, a title, a line of text and an arrow. */
export function ActionCard({
  icon: Icon,
  title,
  description,
  className,
  ...props
}: ActionCardProps) {
  return (
    <Link
      className={cx(
        "group flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-teal hover:shadow-glow-teal",
        focusRing,
        className,
      )}
      {...props}
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-mint text-ink">
        <Icon aria-hidden strokeWidth={1.75} className="size-7" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-display text-body font-bold text-ink">{title}</span>
        <span className="text-caption text-ink-muted">{description}</span>
      </span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink text-ink transition-colors duration-150 group-hover:bg-ink group-hover:text-cream">
        <ArrowRight aria-hidden strokeWidth={1.75} className="size-4" />
      </span>
    </Link>
  );
}
