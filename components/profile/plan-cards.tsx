import { Calendar, Gauge, Layers, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { WorkspaceName } from "@/components/account/workspace-name";
import { WorkspaceUpgrade } from "@/components/billing/workspace-upgrade";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { Tag } from "@/components/ui/tag";
import type { BillingDate } from "@/lib/data/profile";
import type { Usage } from "@/lib/data/studio-types";
import type { Member } from "@/lib/entitlements";
import { formatDay } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { isTeam } from "@/lib/workspace";
import { ManagePlanButton } from "./clerk-actions";

/** Side by side from 768 px, stacked on phones. */
function Columns({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5 md:flex-row md:items-center md:gap-8">{children}</div>;
}

function Rule() {
  return (
    <>
      <Divider className="md:hidden" />
      <Divider orientation="vertical" className="max-md:hidden" />
    </>
  );
}

/** The plan of what is open, when it renews, and the button for it. */
export function PlanCard({ member, billing }: { member: Member; billing: BillingDate | null }) {
  const { plan } = member.entitlements;
  const isPaid = plan === "pro" || plan === "team";
  return (
    <Card variant="outline" aria-label="Plan">
      <Columns>
        <div className="flex flex-col items-start gap-3 md:flex-1">
          <Tag variant="plan" icon={Zap} className="font-bold">
            {plan === "unpaid_team" ? "No plan" : PLANS[plan].name}
          </Tag>
          <p className="text-body text-ink">
            {isTeam(member) ? "Plan of" : "Your current plan,"} <WorkspaceName />
          </p>
        </div>
        <Rule />
        <div className="flex items-center gap-6 md:flex-1">
          <Calendar aria-hidden strokeWidth={1.5} className="size-9 shrink-0 text-ink" />
          {isPaid ? (
            <p className="flex flex-col gap-1 text-label text-ink">
              {billing?.kind === "ends" ? "Ends on" : "Next billing date"}
              <strong className="font-display text-title">{billing ? formatDay(billing.date) : "See Manage plan"}</strong>
            </p>
          ) : (
            <p className="flex flex-col gap-1 text-label text-ink">
              Next billing date
              <strong className="font-display text-title">No payments</strong>
            </p>
          )}
        </div>
        {!member.canBuy ? (
          <Button variant="secondary" size="lg" disabled>
            Ask a team admin
          </Button>
        ) : isPaid ? (
          <ManagePlanButton payer={isTeam(member) ? "org" : "user"} className="max-md:w-full" />
        ) : (
          <WorkspaceUpgrade plan={plan} size="lg" />
        )}
      </Columns>
    </Card>
  );
}

/** This month's generations of what is open. */
export function UsageCard({ usage }: { usage: Usage }) {
  return (
    <Card variant="outline" aria-label="Usage">
      <Columns>
        <div className="flex flex-col gap-2 md:flex-1">
          <h2 className="font-display text-h2 text-ink">Usage</h2>
          <p className="text-label text-ink">Your monthly generation usage</p>
        </div>
        <Rule />
        <Figure icon={Layers} value={usage.used} label="Generations used" />
        <Rule />
        <Figure icon={Gauge} value={usage.remaining} label="Remaining generations" note={`Resets ${usage.renewsOn}`} />
      </Columns>
    </Card>
  );
}

function Figure({ icon: Icon, value, label, note }: { icon: typeof Layers; value: number; label: string; note?: string }) {
  return (
    <div className="flex items-center gap-6 md:flex-1">
      <Icon aria-hidden strokeWidth={1.5} className="size-10 shrink-0 text-ink" />
      <p className="flex flex-col gap-1 text-label text-ink">
        <strong className="font-display text-sample">{value}</strong>
        {label}
        {note && <span className="text-caption text-ink-muted">{note}</span>}
      </p>
    </div>
  );
}
