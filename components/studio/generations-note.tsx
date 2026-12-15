import type { ReactNode } from "react";
import type { Usage } from "@/lib/data/studio-types";

type GenerationsNoteProps = {
  usage: Usage;
  /** What sending now would use. */
  cost: number;
  /** Opens checkout. Shown when there isn't enough left and a bigger plan exists. */
  upgrade: ReactNode;
  /** A short sentence before the numbers. */
  children?: ReactNode;
};

/** Under the message box: what sending uses, or why it can't. */
export function GenerationsNote({ usage, cost, upgrade, children }: GenerationsNoteProps) {
  const { limit, remaining, renewsOn, plan } = usage;
  if (remaining < cost) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-caption text-ink">
          {remaining === 0
            ? `You've used this month's ${limit} generations.`
            : `This needs ${cost} generation${cost === 1 ? "" : "s"} and you have ${remaining} left.`}{" "}
          They renew on {renewsOn}.
        </p>
        {upgrade}
      </div>
    );
  }
  return (
    <p className="text-caption text-ink-muted">
      {children} Uses {cost} of {plan === "team" ? "the team's" : "your"} {remaining} generation{remaining === 1 ? "" : "s"} left.
    </p>
  );
}
