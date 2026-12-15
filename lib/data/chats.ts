/**
 * The studio's writes. Every function takes the caller's userId, which must
 * come from requireUserId().
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { findUpload, uploadPublicId, type UploadedPhoto } from "@/lib/cloudinary/uploads";
import { shorten } from "@/lib/format";
import { db } from "@/prisma/db";

/** AdMuse's fixed reply until ads can be made. */
const SAVED_REPLY = "Your photo is saved. Making ads isn't built yet.";
const TITLE_MAX = 60;

export type NewChat = { uploadId: string; prompt: string };

export type StartChatResult =
  | { ok: true; chatId: string }
  /** photo: no such photo in this user's folder. unavailable: Cloudinary couldn't answer. */
  | { ok: false; reason: "photo" | "unavailable" };

/**
 * Saves a new chat once Cloudinary confirms the photo is this user's. Sending
 * the same upload again returns the first chat, because `Asset.publicId` is unique.
 */
export async function startChatWithPhoto(userId: string, { uploadId, prompt }: NewChat): Promise<StartChatResult> {
  const publicId = uploadPublicId(userId, uploadId);

  const existing = await findChatByPhoto(userId, publicId);
  if (existing) return existing;

  // The network call finishes before the transaction opens.
  let photo: UploadedPhoto | null;
  try {
    photo = await findUpload(userId, uploadId);
  } catch (error) {
    console.error("Couldn't check an upload with Cloudinary.", error);
    return { ok: false, reason: "unavailable" };
  }
  if (!photo) return { ok: false, reason: "photo" };

  try {
    return { ok: true, chatId: await saveChat(userId, prompt, photo) };
  } catch (error) {
    // The same upload sent twice at once: the other request saved it first.
    const winner = isUniqueViolation(error) ? await findChatByPhoto(userId, publicId) : null;
    if (winner) return winner;
    throw error;
  }
}

/** The chat that already uses this photo. A deleted one counts as a photo we can't use. */
async function findChatByPhoto(userId: string, publicId: string): Promise<StartChatResult | null> {
  const asset = await db.orm.public.Asset.where({ publicId, userId })
    .select("chatId")
    .include("chat", (chat) => chat.select("deletedAt"))
    .first();
  if (!asset) return null;
  return asset.chat?.deletedAt ? { ok: false, reason: "photo" } : { ok: true, chatId: asset.chatId };
}

async function saveChat(userId: string, prompt: string, photo: UploadedPhoto): Promise<string> {
  const chatId = randomUUID();
  await db.transaction(async (tx) => {
    const { User, Chat, Asset, Message } = tx.orm.public;
    const user = await User.upsert({ create: { id: userId }, update: { id: userId } });
    if (user.deletedAt) throw new Error("This account is being erased, so it can't start new work.");

    await Chat.create({ id: chatId, userId, title: shorten(prompt, TITLE_MAX) });
    const asset = await Asset.create({ userId, chatId, kind: "upload", ...photo });
    await Message.create({ chatId, position: 1, role: "user", text: prompt, photoAssetId: asset.id });
    await Message.create({ chatId, position: 2, role: "assistant", text: SAVED_REPLY });
  });
  return chatId;
}

/** Postgres's unique violation, as Prisma 8 reports it. */
function isUniqueViolation(error: unknown): boolean {
  return z.object({ sqlState: z.literal("23505") }).safeParse(error).success;
}
