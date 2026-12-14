import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";

export type TagVariant = "plan" | "neutral" | "outline" | "status" | "icon" | "accent";

const variants: Record<TagVariant, string> = {
  plan: "bg-mint text-ink",
  neutral: "bg-mist text-ink",
  outline: "border border-ink bg-surface text-ink",
  status: "border border-line-soft bg-surface text-ink",
  icon: "border border-line-soft bg-surface text-ink",
  // Like the credits pill: a section label with a filled teal icon.
  accent: "bg-mint-soft text-ink [&_svg]:fill-teal-strong [&_svg]:text-teal-strong",
};

type TagProps = {
  variant?: TagVariant;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
};

/** A static label, such as a plan, a state or a badge. */
export function Tag({ variant = "neutral", icon: Icon, children, className }: TagProps) {
  return (
    <span
      className={cx(
        "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full font-mono uppercase [&_svg]:size-4",
        variant === "status" || variant === "icon" ? "px-3 text-caption" : "px-4 text-label",
        variants[variant],
        className,
      )}
    >
      {variant === "status" && <span aria-hidden className="size-3 rounded-full bg-teal" />}
      {Icon && <Icon aria-hidden strokeWidth={1.75} />}
      {children}
    </span>
  );
}
