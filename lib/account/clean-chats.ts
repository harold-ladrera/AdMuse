/** Erases chats whose time to be brought back is over. Safe to stop and run again. */
import { destroyFiles } from "@/lib/cloudinary/erase";
import { eraseChat, findFiles, findLiveJobs, KEEP_DELETED_DAYS, type DeletedChat } from "@/lib/data/deletes";
import { recoverJobs } from "@/lib/jobs/recover";

/** Chats deleted before this can be erased. */
export function eraseBefore(now = new Date()): Date {
  return new Date(now.getTime() - KEEP_DELETED_DAYS * 24 * 60 * 60_000);
}

/** Files first, then rows. False when a job in it couldn't end yet, or support brought it back. */
export async function cleanChat(chat: DeletedChat, before: Date): Promise<boolean> {
  const scope = { workspaceId: chat.workspaceId, chatId: chat.id };
  // Nobody opened the chat to end its stuck jobs. This also refunds them.
  await recoverJobs(chat.workspaceId, await findLiveJobs(scope));
  if ((await findLiveJobs(scope)).length > 0) return false;
  await destroyFiles(await findFiles(scope));
  return eraseChat(chat, before);
}
