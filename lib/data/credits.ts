/**
 * The monthly generations of a workspace. Both functions run inside the
 * caller's transaction, together with the job rows they pay for. Every change
 * to `used` adds its ledger entry, so `used` always equals the entries' sum.
 */
import type { WorkspaceId } from "@/lib/workspace";
import type { Tx } from "./generations";

/** Thrown to undo the whole transaction: nothing is made or charged. */
export class NotEnoughLeft extends Error {
  constructor(
    readonly needed: number,
    readonly left: number,
  ) {
    super(`This needs ${needed} generations and ${left} are left.`);
  }
}

/** First day of this UTC month, such as "2026-12-01". */
export function currentPeriod(): string {
  return `${new Date().toISOString().slice(0, 7)}-01`;
}

/**
 * Takes the jobs' cost from this month, all or nothing, and gives the month
 * they belong to. `limit` comes from the caller's entitlements. The check and
 * the change are one statement, so requests at the same time queue up behind
 * the row and the limit holds.
 */
export async function charge(
  tx: Tx,
  workspaceId: WorkspaceId,
  limit: number,
  jobs: Array<{ id: string; cost: number }>,
): Promise<string> {
  const { UsagePeriod, CreditEntry } = tx.orm.public;
  const periodStart = currentPeriod();
  const cost = jobs.reduce((sum, job) => sum + job.cost, 0);
  await UsagePeriod.upsert({ create: { workspaceId, periodStart, used: 0 }, update: { workspaceId } });
  const { affectedRows } = await tx.execute(
    tx.raw.sql`
      UPDATE "public"."UsagePeriod" SET "used" = "used" + ${cost}::int
      WHERE "workspaceId" = ${workspaceId as string} AND "periodStart" = ${periodStart}::date AND "used" + ${cost}::int <= ${limit}::int`
      .affectedCount()
      .build(),
  );
  if (affectedRows === 0) {
    const period = await UsagePeriod.first({ workspaceId, periodStart });
    throw new NotEnoughLeft(cost, Math.max(0, limit - (period?.used ?? 0)));
  }
  for (const job of jobs) {
    await CreditEntry.create({ workspaceId, periodStart, generationId: job.id, amount: job.cost, reason: "charge" });
  }
  return periodStart;
}

/**
 * Gives back what a job cost, to the month and workspace that paid. Call it
 * only when this transaction moved the job to failed. Jobs from before billing
 * have no charge, so they get nothing back.
 */
export async function refund(tx: Tx, generationId: string): Promise<void> {
  const paid = await tx.orm.public.CreditEntry.first({ generationId, reason: "charge" });
  if (!paid) return;
  const { workspaceId, periodStart, amount } = paid;
  await tx.orm.public.CreditEntry.create({ workspaceId, periodStart, generationId, amount: -amount, reason: "refund" });
  await tx.execute(
    tx.raw.sql`
      UPDATE "public"."UsagePeriod" SET "used" = "used" - ${amount}::int
      WHERE "workspaceId" = ${workspaceId} AND "periodStart" = ${periodStart}::date`
      .affectedCount()
      .build(),
  );
}
