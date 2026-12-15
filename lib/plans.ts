/**
 * Every plan: its price, its limits and what it includes. The pricing page
 * and billing both read this, so what we advertise is what we enforce. The
 * keys are the plan keys in Clerk Billing.
 */
export type Plan = {
  name: string;
  monthlyPriceUsd: number;
  /** AI images per UTC calendar month. Shared by everyone when maxPeople is more than 1. */
  generations: number;
  /** The most variations one prompt can make. */
  variations: number;
  maxPeople: number;
  hdDownload: boolean;
  fullHistory: boolean;
};

const pro: Plan = {
  name: "Pro",
  monthlyPriceUsd: 19,
  generations: 200,
  variations: 4,
  maxPeople: 1,
  hdDownload: true,
  fullHistory: true,
};

export const PLANS = {
  free: {
    name: "Free",
    monthlyPriceUsd: 0,
    generations: 10,
    variations: 2,
    maxPeople: 1,
    hdDownload: false,
    fullHistory: false,
  },
  pro,
  // Everything in Pro, for a team that shares one allowance.
  team: { ...pro, name: "Team", monthlyPriceUsd: 49, generations: 600, maxPeople: 5 },
} satisfies Record<string, Plan>;
