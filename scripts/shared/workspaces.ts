/** Made up members for the database checks, and what they leave behind. */
import { toMember, type Member } from "../../lib/entitlements";
import { toCaller } from "../../lib/workspace";
import { db } from "../../prisma/db";

/** On Pro, or in a paid team. */
export function paidMember(userId: string, orgId: string | null = null): Member {
  return toMember(toCaller(userId, orgId), () => true, "org:admin");
}

/** `used` and the sum of the ledger, month by month. They must always be equal. */
export async function readLedger(workspaceIds: string[]) {
  const { UsagePeriod, CreditEntry } = db.orm.public;
  const periods = await UsagePeriod.where((p) => p.workspaceId.in(workspaceIds)).all();
  const entries = await CreditEntry.where((e) => e.workspaceId.in(workspaceIds)).all();
  const months = periods.map((period) => ({
    used: period.used,
    sum: entries
      .filter((e) => e.workspaceId === period.workspaceId && String(e.periodStart) === String(period.periodStart))
      .reduce((sum, e) => sum + e.amount, 0),
  }));
  return { ok: months.every(({ used, sum }) => used === sum), months, entries };
}

/** Removes every row of these made up workspaces and users. */
export async function removeRows(workspaceIds: string[], userIds: string[]) {
  const { Chat, CreditEntry, UsagePeriod, User } = db.orm.public;
  for (const workspaceId of workspaceIds) {
    if (!/^(user|org)_check_/.test(workspaceId)) throw new Error(`${workspaceId} isn't a check's own workspace.`);
    await Chat.where({ workspaceId }).deleteAll();
    await CreditEntry.where({ workspaceId }).deleteAll();
    await UsagePeriod.where({ workspaceId }).deleteAll();
  }
  for (const id of userIds) await User.where({ id }).deleteAll();
}
