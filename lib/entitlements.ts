/**
 * What the open workspace may do. This is the only code that knows Clerk's
 * plan and feature keys. Everything else asks for entitlements, so a limit
 * never depends on a plan's name somewhere in a component.
 */
import { FREE_HISTORY_DAYS, PLANS } from "@/lib/plans";
import { isTeam, type Caller } from "@/lib/workspace";

export type PaidPlan = "pro" | "team";
export type PlanKey = "free" | PaidPlan | "unpaid_team";

/** Who buys each paid plan: a person for Personal, or a team. The keys are the plan keys in Clerk Billing. */
export const PAID_PLANS: Record<PaidPlan, { payer: "user" | "org" }> = {
  pro: { payer: "user" },
  team: { payer: "org" },
};

export const FEATURES = ["four_variations", "hd_download", "full_history"] as const;
type Feature = (typeof FEATURES)[number];

/** Each prompt makes at least this many ads. */
export const MIN_VARIATIONS = 2;

export type Entitlements = {
  plan: PlanKey;
  /** AI images per UTC calendar month. 0 means this workspace can't make ads. */
  generations: number;
  maxVariations: number;
  /** False: previews and downloads are at most 800 px. */
  hdDownload: boolean;
  /** Null: every chat shows. */
  historyDays: number | null;
};

/** The signed-in user, the open workspace, and what its plan allows. */
export type Member = Caller & {
  entitlements: Entitlements;
  /** May buy a plan for what is open: anyone for Personal, admins for a team. Only decides which button shows. Clerk checks it again. */
  canBuy: boolean;
};

/** Clerk's `has()`, from auth(). It reads the signed session token and makes no request. */
type Has = (check: { plan: string } | { feature: string }) => boolean;

/**
 * Always asks with the scope of what is open, `user:` or `org:`. Without one,
 * Clerk looks at the person's and the team's plans together, and a member's
 * own Pro would count in an unpaid team.
 */
export function entitlementsFrom(has: Has, inTeam: boolean): Entitlements {
  const scope = inTeam ? "org" : "user";
  const paid: PaidPlan = inTeam ? "team" : "pro";
  const isPaid = has({ plan: `${scope}:${paid}` });
  const can = (feature: Feature) => isPaid && has({ feature: `${scope}:${feature}` });
  return {
    plan: isPaid ? paid : inTeam ? "unpaid_team" : "free",
    generations: isPaid ? PLANS[paid].generations : inTeam ? 0 : PLANS.free.generations,
    maxVariations: can("four_variations") ? PLANS[paid].variations : PLANS.free.variations,
    hdDownload: can("hd_download"),
    historyDays: can("full_history") ? null : FREE_HISTORY_DAYS,
  };
}

export function toMember(caller: Caller, has: Has, orgRole: string | null | undefined): Member {
  const inTeam = isTeam(caller);
  return { ...caller, entitlements: entitlementsFrom(has, inTeam), canBuy: !inTeam || orgRole === "org:admin" };
}
