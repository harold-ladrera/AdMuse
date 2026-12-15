/**
 * The studio's writes. Every function takes the member, which must come from
 * requireMember(). Photos are found by user, chats by workspace.
 */
import { randomUUID } from "node:crypto";
import { findUpload, uploadPublicId, type UploadedPhoto } from "@/lib/cloudinary/uploads";
import { shorten } from "@/lib/format";
import type { Member } from "@/lib/entitlements";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";
import { isUniqueViolation } from "./errors";
import { checkVariations, ensureUser, orNotEnough, queueAds, type NotAllowed } from "./generations";

const TITLE_MAX = 60;

export type NewChat = { uploadId: string; prompt: string; count: number };

export type StartChatResult =
  /** jobIds: the queued ads to run. Empty when the chat was already there. */
  | { ok: true; chatId: string; jobIds: string[] }
  /** photo: no such photo in this user's folder, or it is in a chat somewhere else. unavailable: Cloudinary couldn't answer. */
  | { ok: false; reason: "photo" }
  | { ok: false; reason: "unavailable" }
  | NotAllowed;

/**
 * Saves a new chat and queues its ads once Cloudinary confirms the photo is this user's. Sending
 * the same upload again returns the first chat, because `Asset.publicId` is unique.
 */
export async function startChatWithPhoto(member: Member, { uploadId, prompt, count }: NewChat): Promise<StartChatResult> {
  const tooMany = checkVariations(count, member.entitlements);
  if (tooMany) return tooMany;
  const publicId = uploadPublicId(member.userId, uploadId);

  const existing = await findChatByPhoto(member.workspaceId, publicId);
  if (existing) return existing;

  // The network call finishes before the transaction opens.
  let photo: UploadedPhoto | null;
  try {
    photo = await findUpload(member.userId, uploadId);
  } catch (error) {
    console.error("Couldn't check an upload with Cloudinary.", error);
    return { ok: false, reason: "unavailable" };
  }
  if (!photo) return { ok: false, reason: "photo" };

  try {
    return await orNotEnough(() => saveChat(member, { uploadId, prompt, count }, photo));
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // The same upload sent twice at once: the other request saved it first.
    // Without a chat here, the photo is already used in another workspace.
    return (await findChatByPhoto(member.workspaceId, publicId)) ?? { ok: false, reason: "photo" };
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

async function saveChat(member: Member, { uploadId, prompt, count }: NewChat, photo: UploadedPhoto) {
  const { userId, workspaceId } = member;
  const chatId = randomUUID();
  const jobIds = await db.transaction(async (tx) => {
    const { Chat, Asset } = tx.orm.public;
    await ensureUser(tx, userId);
    await Chat.create({ id: chatId, workspaceId, title: shorten(prompt, TITLE_MAX) });
    // Before the charge: the same upload sent twice stops here, at its unique public id.
    const asset = await Asset.create({ workspaceId, chatId, kind: "upload", ...photo });
    return queueAds(tx, member, { chatId, position: 1, prompt, count, sourceAssetId: asset.id, withPhoto: true, requestKey: uploadId });
  });
  return { ok: true as const, chatId, jobIds };
}
