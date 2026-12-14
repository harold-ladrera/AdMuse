import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx, focusRing, pressable } from "./cx";

type NavMenuProps = {
  /** Accessible name for the nav landmark. */
  label: string;
  children: ReactNode;
  className?: string;
};

/** A vertical list of navigation pills, such as the account menu. */
export function NavMenu({ label, children, className }: NavMenuProps) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-col gap-2">{children}</ul>
    </nav>
  );
}

type NavItemProps = ComponentProps<typeof Link> & {
  icon: LucideIcon;
  /** The current page. Shown in yellow. */
  active?: boolean;
};

export function NavItem({ icon: Icon, active, className, children, ...props }: NavItemProps) {
  return (
    <li>
      <Link
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex h-10 items-center gap-5 rounded-full border px-5 text-label text-ink",
          active
            ? "border-yellow bg-yellow font-semibold"
            : "border-line bg-surface hover:bg-mint-soft",
          focusRing,
          pressable,
          className,
        )}
        {...props}
      >
        <Icon aria-hidden strokeWidth={1.75} className="size-5 shrink-0" />
        {children}
      </Link>
    </li>
  );
}
