import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx, focusRing, pressable } from "./cx";

type NavTabProps = ComponentProps<typeof Link> & {
  icon: LucideIcon;
  /** The current section. Shown in ink. */
  active?: boolean;
};

/** A top-level section link in the header, such as Studio or Pricing. */
export function NavTab({ icon: Icon, active, className, children, ...props }: NavTabProps) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cx(
        "inline-flex h-11 items-center justify-center gap-4 rounded-full px-8 font-mono text-label uppercase",
        active ? "bg-ink text-cream" : "text-ink hover:bg-mint-soft",
        focusRing,
        pressable,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden strokeWidth={1.5} className="size-6 shrink-0" />
      {children}
    </Link>
  );
}
