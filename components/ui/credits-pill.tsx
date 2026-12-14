import { Zap } from "lucide-react";
import { cx } from "./cx";

type CreditsPillProps = {
  credits: number;
  className?: string;
};

/** Shows the generations left this month. */
export function CreditsPill({ credits, className }: CreditsPillProps) {
  return (
    <span
      className={cx(
        "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-mint-soft px-4 font-mono text-label uppercase text-ink",
        className,
      )}
    >
      <Zap aria-hidden strokeWidth={1.75} className="size-5 fill-teal-strong text-teal-strong" />
      {credits} credits
    </span>
  );
}
