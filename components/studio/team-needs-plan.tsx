import type { ReactNode } from "react";
import { WorkspaceName } from "@/components/account/workspace-name";

/** Takes the message box's place in a team without a plan. `upgrade` is empty for members, who can't buy. */
export function TeamNeedsPlan({ upgrade }: { upgrade: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-line-soft bg-mist p-4">
      <p className="font-display text-h2 text-ink">
        <WorkspaceName /> needs the Team plan to make ads.
      </p>
      <p className="text-body text-ink-muted">
        {upgrade ? "Everyone in the team shares its generations. You can already invite people." : "Ask a team admin to upgrade."}
      </p>
      {upgrade}
    </div>
  );
}
