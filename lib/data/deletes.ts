/**
 * Deleting chats and accounts. Rows are the only list of files, so callers
 * delete the files first and the rows after.
 */
import { io } from "next/cache";
import { resultFiles, type StoredFile } from "@/lib/cloudinary/erase";
import type { StaleJob } from "@/lib/jobs/recover";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";

/** Support can undo a deleted chat for this long. Then `npm run clean:chats` erases it. */
export const KEEP_DELETED_DAYS = 35;

/** Hides a chat everywhere at once. False when there is no such chat in this workspace, or it is already deleted. */
export async function deleteChat(workspaceId: WorkspaceId, chatId: string): Promise<boolean> {
  const deleted = await db.orm.public.Chat.where({ id: chatId, workspaceId })
    .where((chat) => chat.deletedAt.isNull())
    .updateAndCount({ deletedAt: new Date() });
  return deleted > 0;
}

export type DeletedChat = { id: string; workspaceId: WorkspaceId; title: string };

/** Chats of every workspace that were deleted before `before`. Only for the cleanup command. */
export async function findChatsToErase(before: Date): Promise<DeletedChat[]> {
  const chats = await db.orm.public.Chat.where((chat) => chat.deletedAt.lt(before)).select("id", "workspaceId", "title").all();
  return chats.map((chat) => ({ ...chat, workspaceId: chat.workspaceId as WorkspaceId }));
}

type Scope = { workspaceId: WorkspaceId; chatId?: string };
const toFilter = ({ workspaceId, chatId }: Scope) => (chatId ? { workspaceId, chatId } : { workspaceId });

/** The jobs that haven't ended, in one chat or the whole workspace, also in deleted chats. */
export async function findLiveJobs(scope: Scope): Promise<StaleJob[]> {
  const jobs = await db.orm.public.Generation.where(toFilter(scope))
    .where((job) => job.status.in(["queued", "running"]))
    .select("id", "status", "createdAt", "startedAt")
    .all();
  return jobs.flatMap((job) =>
    job.status === "queued" || job.status === "running"
      ? [{ id: job.id, status: job.status, since: job.startedAt ?? job.createdAt }]
      : [],
  );
}

/** Every file of one chat or the whole workspace, also in deleted chats, and what its failed jobs may have left. */
export async function findFiles(scope: Scope): Promise<StoredFile[]> {
  const { Asset, Generation } = db.orm.public;
  const assets = await Asset.where(toFilter(scope)).select("publicId").all();
  const unsaved = await Generation.where(toFilter(scope))
    .where((job) => job.status.neq("succeeded"))
    .select("id")
    .all();
  return [
    ...assets.map(({ publicId }): StoredFile => ({ publicId, type: "authenticated" })),
    ...unsaved.flatMap((job) => resultFiles(job.id)),
  ];
}

/** Erases a deleted chat's rows. Credit entries stay. Nothing happens if support brought it back meanwhile. */
export async function eraseChat({ id, workspaceId }: DeletedChat, before: Date): Promise<boolean> {
  const erased = await db.orm.public.Chat.where({ id, workspaceId })
    .where((chat) => chat.deletedAt.lt(before))
    .deleteAndCount();
  return erased > 0;
}

/**
 * From here the account can't start work. ensureUser() locks the same row, so a
 * send either committed before this, and its jobs show in findLiveJobs(), or is refused.
 */
export async function markAccountDeleting(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const { User } = tx.orm.public;
    await User.upsert({ create: { id: userId }, update: { id: userId } });
    await User.where({ id: userId })
      .where((user) => user.deletedAt.isNull())
      .updateAndCount({ deletedAt: new Date() });
  });
}

export async function isAccountDeleting(userId: string): Promise<boolean> {
  // The profile page reads this while rendering. See lib/data/studio.ts.
  await io();
  const user = await db.orm.public.User.where({ id: userId }).select("deletedAt").first();
  return Boolean(user?.deletedAt);
}

/** Which of these photos are used in a team's chat. They live in the sender's folder but belong to the team. */
export async function findTeamPhotos(personal: WorkspaceId, publicIds: string[]): Promise<Set<string>> {
  if (publicIds.length === 0) return new Set();
  const assets = await db.orm.public.Asset.where((asset) => asset.publicId.in(publicIds))
    .where((asset) => asset.workspaceId.neq(personal))
    .select("publicId")
    .all();
  return new Set(assets.map((asset) => asset.publicId));
}

/**
 * Erases everything in someone's Personal. What they made in teams stays, and so
 * does their User row (only an id): team messages point at it, and it keeps a
 * session that hasn't ended yet from starting work.
 */
export async function erasePersonalRows(personal: WorkspaceId): Promise<void> {
  await db.transaction(async (tx) => {
    const { Chat, CreditEntry, UsagePeriod } = tx.orm.public;
    await Chat.where({ workspaceId: personal }).deleteAndCount();
    await CreditEntry.where({ workspaceId: personal }).deleteAndCount();
    await UsagePeriod.where({ workspaceId: personal }).deleteAndCount();
  });
}
