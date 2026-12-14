import Link from "next/link";
import { Bell, Box, ChevronDown, Tag } from "lucide-react";
import { Avatar } from "./avatar";
import { CreditsPill } from "./credits-pill";
import { cx, focusRing } from "./cx";
import { IconButton } from "./icon-button";
import { Logo } from "./logo";
import { Skeleton } from "./skeleton";
import { NavTab } from "./nav-tab";

type TopNavProps = {
  active?: "studio" | "pricing";
  /** Generations left. null while loading shows a placeholder. */
  credits: number | null;
  user: { name: string; avatarSrc?: string };
  className?: string;
};

/**
 * The app header. On phones the section tabs move to a second row.
 * Data (credits, user) comes from the caller.
 */
export function TopNav({ active, credits, user, className }: TopNavProps) {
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

      <div className="flex items-center justify-self-end gap-3 lg:gap-8">
        {credits === null ? (
          <Skeleton radius="full" className="h-10 w-28 lg:w-36" />
        ) : (
          <CreditsPill credits={credits} />
        )}
        <span className="hidden sm:block">
          <IconButton icon={Bell} label="Notifications" shape="round" />
        </span>
        <Link
          href="/profile"
          aria-label="Account"
          className={cx("inline-flex items-center gap-2 rounded-full", focusRing)}
        >
          <Avatar src={user.avatarSrc} name={user.name} className="size-10 lg:size-13" />
          <ChevronDown aria-hidden strokeWidth={1.75} className="size-5 text-ink" />
        </Link>
      </div>
    </header>
  );
}
