/**
 * The studio's data reads. Every function takes the caller's userId and
 * returns only that user's rows: a chat that is missing and a chat that
 * belongs to someone else both come back as null.
 *
 * For now these read sample data. The database plan replaces the bodies
 * here and nothing else.
 */
import type { ChatDetail, ChatSummary, Usage } from "./studio-types";
import { sampleChats, sampleUsage } from "./sample/studio";

/** The user's chats, newest first. */
export async function listChats(userId: string): Promise<ChatSummary[]> {
  const chats = await sampleChats(userId);
  return chats
    .map(({ id, title, thumbnail, updatedAt }) => ({ id, title, thumbnail, updatedAt }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One chat with its messages, or null when it isn't the user's. */
export async function getChat(userId: string, chatId: string): Promise<ChatDetail | null> {
  const chats = await sampleChats(userId);
  return chats.find((chat) => chat.id === chatId) ?? null;
}

/** Generations used and left this UTC month. */
export async function getUsage(userId: string): Promise<Usage> {
  return sampleUsage(userId);
}
