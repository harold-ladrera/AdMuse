import Link from "next/link";
import { Zap } from "lucide-react";
import type { PlanKey } from "@/lib/entitlements";
import { PLANS } from "@/lib/plans";
import { cx, focusRing } from "./cx";

type UsagePillProps = {
  usage: { plan: PlanKey; remaining: number };
  className?: string;
};

/** The open workspace's plan and the generations left this month. Opens the plans. */
export function UsagePill({ usage: { plan, remaining }, className }: UsagePillProps) {
  return (
    <Link
      href="/pricing"
      className={cx(
        "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-mint-soft px-4 font-mono text-label uppercase text-ink",
        focusRing,
        className,
      )}
    >
      <Zap aria-hidden strokeWidth={1.75} className="size-5 fill-teal-strong text-teal-strong" />
      {plan === "unpaid_team" ? (
        "No plan"
      ) : (
        <span>
          {/* Phones have room for the number only. */}
          <span className="max-sm:sr-only">{PLANS[plan].name} · </span>
          {remaining} left
        </span>
      )}
    </Link>
  );
}
