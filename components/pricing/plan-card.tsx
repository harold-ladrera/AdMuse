import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { GlowStreak } from "@/components/ui/glow-streak";
import { Tag } from "@/components/ui/tag";
import type { Plan } from "@/lib/plans";

type PlanCardProps = {
  plan: Plan;
  description: string;
  /** What the plan includes, one line each. */
  features: ReactNode[];
  /** The main plan: a teal streak crosses its corner. */
  highlighted?: boolean;
  /** The button, lined up at the bottom of every card. */
  action: ReactNode;
};

/** One plan: name, price, what it includes and its button. */
export function PlanCard({ plan, description, features, highlighted, action }: PlanCardProps) {
  return (
    <Card variant="outline" className="relative overflow-hidden">
      {highlighted && <GlowStreak size="lg" className="-top-36 right-4" />}

      <h2 className="relative flex">
        <Tag variant={plan.monthlyPriceUsd > 0 ? "plan" : "neutral"}>{plan.name}</Tag>
      </h2>

      <div className="relative flex flex-col gap-3">
        <p className="flex items-baseline gap-3">
          <span className="font-display text-display-md">${plan.monthlyPriceUsd}</span>
          <span>/ month</span>
        </p>
        <p className="text-balance">{description}</p>
      </div>

      <Divider />

      <ul className="flex flex-col gap-4">
        {features.map((feature, index) => (
          <li key={index} className="flex gap-4">
            <Check aria-hidden strokeWidth={2} className="mt-0.5 size-5 shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col pt-4">{action}</div>
    </Card>
  );
}
