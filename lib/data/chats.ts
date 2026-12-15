/**
 * The studio's writes. Every function takes the caller, which must come from
 * requireCaller(). Photos are found by user, chats by workspace.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { findUpload, uploadPublicId, type UploadedPhoto } from "@/lib/cloudinary/uploads";
import { shorten } from "@/lib/format";
import type { Caller, WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";
import { ensureUser, queueAds } from "./generations";

const TITLE_MAX = 60;

export type NewChat = { uploadId: string; prompt: string };

export type StartChatResult =
  /** jobIds: the queued ads to run. Empty when the chat was already there. */
  | { ok: true; chatId: string; jobIds: string[] }
  /** photo: no such photo in this user's folder, or it is in a chat somewhere else. unavailable: Cloudinary couldn't answer. */
  | { ok: false; reason: "photo" | "unavailable" };

/**
 * Saves a new chat and queues its ads once Cloudinary confirms the photo is this user's. Sending
 * the same upload again returns the first chat, because `Asset.publicId` is unique.
 */
export async function startChatWithPhoto(caller: Caller, { uploadId, prompt }: NewChat): Promise<StartChatResult> {
  const publicId = uploadPublicId(caller.userId, uploadId);

  const existing = await findChatByPhoto(caller.workspaceId, publicId);
  if (existing) return existing;

  // The network call finishes before the transaction opens.
  let photo: UploadedPhoto | null;
  try {
    photo = await findUpload(caller.userId, uploadId);
  } catch (error) {
    console.error("Couldn't check an upload with Cloudinary.", error);
    return { ok: false, reason: "unavailable" };
  }
  if (!photo) return { ok: false, reason: "photo" };

  try {
    return { ok: true, ...(await saveChat(caller, uploadId, prompt, photo)) };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // The same upload sent twice at once: the other request saved it first.
    // Without a chat here, the photo is already used in another workspace.
    return (await findChatByPhoto(caller.workspaceId, publicId)) ?? { ok: false, reason: "photo" };
  }
}

/** The chat in this workspace that already uses this photo. A deleted one counts as a photo we can't use. */
async function findChatByPhoto(workspaceId: WorkspaceId, publicId: string): Promise<StartChatResult | null> {
  const asset = await db.orm.public.Asset.where({ publicId, workspaceId })
    .select("chatId")
    .include("chat", (chat) => chat.select("deletedAt"))
    .first();
  if (!asset) return null;
  return asset.chat?.deletedAt ? { ok: false, reason: "photo" } : { ok: true, chatId: asset.chatId, jobIds: [] };
}

async function saveChat(caller: Caller, uploadId: string, prompt: string, photo: UploadedPhoto) {
  const { userId, workspaceId } = caller;
  const chatId = randomUUID();
  const jobIds = await db.transaction(async (tx) => {
    const { Chat, Asset } = tx.orm.public;
    await ensureUser(tx, userId);
    await Chat.create({ id: chatId, workspaceId, title: shorten(prompt, TITLE_MAX) });
    const asset = await Asset.create({ workspaceId, chatId, kind: "upload", ...photo });
    return queueAds(tx, caller, { chatId, position: 1, prompt, sourceAssetId: asset.id, withPhoto: true, requestKey: uploadId });
  });
  return { chatId, jobIds };
}

/** Postgres's unique violation, as Prisma 8 reports it. */
function isUniqueViolation(error: unknown): boolean {
  return z.object({ sqlState: z.literal("23505") }).safeParse(error).success;
}
