/** What each plan allows. Generations are counted per UTC calendar month. */
export const PLANS = {
  free: { generations: 10, variations: 2 },
  pro: { generations: 200, variations: 4 },
} as const;
