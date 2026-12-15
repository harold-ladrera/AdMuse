import Link from "next/link";
import { Bell, Box, Tag } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx, focusRing } from "./cx";
import { IconButton } from "./icon-button";
import { Logo } from "./logo";
import { Skeleton } from "./skeleton";
import { NavTab } from "./nav-tab";
import { UsagePill } from "./usage-pill";

type TopNavProps = {
  active?: "studio" | "pricing";
  /**
   * The open workspace's plan and generations left. null while loading shows a
   * placeholder. Leave it out when signed out, and no pill shows.
   */
  usage?: ComponentProps<typeof UsagePill>["usage"] | null;
  /** The account control, such as the avatar menu. Leave it out when signed out. */
  account?: ReactNode;
  className?: string;
};

/**
 * The app header. On phones the section tabs move to a second row.
 * Data (usage, account) comes from the caller.
 */
export function TopNav({ active, usage, account, className }: TopNavProps) {
  return (
    <header
      className={cx(
        "grid grid-cols-[auto_1fr] items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 shadow-card lg:grid-cols-[1fr_auto_1fr] lg:px-10",
        className,
      )}
    >
      <Link href="/" aria-label="AdMuse home" className={cx("justify-self-start rounded-md", focusRing)}>
        <span className="hidden sm:block">
          <Logo />
        </span>
        <span className="sm:hidden">
          <Logo withWordmark={false} />
        </span>
      </Link>

      <nav
        aria-label="Main"
        className="order-last col-span-2 grid grid-cols-2 gap-2 lg:order-none lg:col-span-1 lg:flex lg:gap-6"
      >
        <NavTab href="/studio" icon={Box} active={active === "studio"}>
          Studio
        </NavTab>
        <NavTab href="/pricing" icon={Tag} active={active === "pricing"}>
          Pricing
        </NavTab>
      </nav>

      <div className="flex min-h-10 items-center justify-self-end gap-3 lg:min-h-13 lg:gap-8">
        {usage === null && <Skeleton radius="full" className="h-10 w-28 lg:w-36" />}
        {usage && <UsagePill usage={usage} />}
        <span className="hidden sm:block">
          <IconButton icon={Bell} label="Notifications" shape="round" />
        </span>
        {account}
      </div>
    </header>
  );
}
