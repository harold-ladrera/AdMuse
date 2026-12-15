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
      <ul className="flex flex-col gap-3">{children}</ul>
    </nav>
  );
}

const itemClasses = (active: boolean | undefined, size: "md" | "lg", className?: string) =>
  cx(
    "flex w-full items-center border text-ink",
    size === "lg" ? "h-12 gap-7 rounded-lg px-6 text-body font-medium" : "h-10 gap-5 rounded-full px-5 text-label",
    active ? "border-yellow bg-yellow" : "bg-surface hover:bg-mint-soft",
    active && size === "md" && "font-semibold",
    !active && (size === "lg" ? "border-ink" : "border-line"),
    focusRing,
    pressable,
    className,
  );

type NavButtonProps = ComponentProps<"button"> & { icon: LucideIcon };

/** A menu item that opens something instead of going to a page. Always the large size. */
export function NavButton({ icon: Icon, className, children, type = "button", ...props }: NavButtonProps) {
  return (
    <li>
      <button type={type} className={cx("cursor-pointer", itemClasses(false, "lg", className))} {...props}>
        <Icon aria-hidden strokeWidth={1.75} className="size-6 shrink-0" />
        {children}
      </button>
    </li>
  );
}

type NavItemProps = ComponentProps<typeof Link> & {
  /** lg: the squarer items of the profile page. */
  size?: "md" | "lg";
  icon: LucideIcon;
  /** The current page. Shown in yellow. */
  active?: boolean;
};

export function NavItem({ icon: Icon, active, size = "md", className, children, ...props }: NavItemProps) {
  return (
    <li>
      <Link
        aria-current={active ? "page" : undefined}
        className={itemClasses(active, size, className)}
        {...props}
      >
        <Icon aria-hidden strokeWidth={1.75} className={size === "lg" ? "size-6 shrink-0" : "size-5 shrink-0"} />
        {children}
      </Link>
    </li>
  );
}
