/**
 * The job queue: one Generation row is one image. Every function takes the
 * owner's userId, and every status change checks the status it expects, so
 * two workers can't both finish a job.
 *
 * Nothing is charged yet. The billing plan adds the charge to queueAds() and
 * the retry, and the refund to failJob(), inside these same transactions.
 */
import { randomUUID } from "node:crypto";
import type { ResultImage } from "@/lib/cloudinary/generations";
import { db } from "@/prisma/db";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How many ads one prompt makes. */
export const VARIATIONS = 2;
const REPLY = `Here are ${VARIATIONS} takes on your ad.`;

export type FailureCode = "provider_refused" | "provider_unavailable" | "not_found" | "timed_out";

/** First day of this UTC month, such as "2026-12-01". */
function currentPeriod(): string {
  return `${new Date().toISOString().slice(0, 7)}-01`;
}

/** Adds the user's row with their first write. An account being erased can't start work. */
export async function ensureUser(tx: Tx, userId: string): Promise<void> {
  const user = await tx.orm.public.User.upsert({ create: { id: userId }, update: { id: userId } });
  if (user.deletedAt) throw new Error("This account is being erased, so it can't start new work.");
}

/** Jobs link to their month. `used` stays as it is until billing charges. */
async function ensurePeriod(tx: Tx, userId: string): Promise<string> {
  const periodStart = currentPeriod();
  await tx.orm.public.UsagePeriod.upsert({ create: { userId, periodStart, used: 0 }, update: { userId } });
  return periodStart;
}

type AdRequest = {
  chatId: string;
  position: number;
  prompt: string;
  sourceAssetId: string;
  /** Only when this message brings the photo. Later messages carry on with it. */
  withPhoto: boolean;
  requestKey: string;
};

/** Adds the user's message, AdMuse's reply and the reply's queued jobs. Returns the job ids. */
export async function queueAds(tx: Tx, userId: string, request: AdRequest): Promise<string[]> {
  const { chatId, position, prompt, sourceAssetId, withPhoto, requestKey } = request;
  const { Message, Generation } = tx.orm.public;
  const periodStart = await ensurePeriod(tx, userId);
  await Message.create({ chatId, position, role: "user", text: prompt, photoAssetId: withPhoto ? sourceAssetId : null });
  const reply = await Message.create({ chatId, position: position + 1, role: "assistant", text: REPLY });

  const jobIds: string[] = [];
  for (let variation = 1; variation <= VARIATIONS; variation++) {
    const id = randomUUID();
    await Generation.create({
      id,
      userId,
      chatId,
      messageId: reply.id,
      sourceAssetId,
      action: "generate",
      prompt,
      status: "queued",
      idempotencyKey: `${requestKey}:${variation}`,
      cost: 1,
      periodStart,
      // One millisecond apart, so the tiles keep their order.
      createdAt: new Date(Date.now() + variation),
    });
    jobIds.push(id);
  }
  return jobIds;
}

export type SendResult =
  | { ok: true; jobIds: string[] }
  /** missing: no such chat for this user. busy: its last ads aren't done. */
  | { ok: false; reason: "missing" | "busy" };

/** Saves a prompt in an existing chat and queues its ads. The same requestId again changes nothing. */
export async function sendPromptToChat(
  userId: string,
  { chatId, requestId, prompt }: { chatId: string; requestId: string; prompt: string },
): Promise<SendResult> {
  return db.transaction(async (tx): Promise<SendResult> => {
    const { Chat, Message, Generation } = tx.orm.public;
    // Locks the chat until the end, so two sends can't take the same position or both find it idle.
    const chat = await Chat.where({ id: chatId, userId })
      .where((c) => c.deletedAt.isNull())
      .select("id")
      .forUpdate()
      .first();
    if (!chat) return { ok: false, reason: "missing" };

    const repeat = await Generation.where({ userId, chatId, idempotencyKey: `${requestId}:1` }).select("id").first();
    if (repeat) return { ok: true, jobIds: [] };

    const live = await Generation.where({ userId, chatId })
      .where((job) => job.status.in(["queued", "running"]))
      .select("id")
      .first();
    if (live) return { ok: false, reason: "busy" };

    const last = await Message.where({ chatId }).orderBy((m) => m.position.desc()).select("position").first();
    const photo = await Message.where({ chatId })
      .where((m) => m.photoAssetId.isNotNull())
      .orderBy((m) => m.position.desc())
      .select("photoAssetId")
      .first();
    if (!last || !photo?.photoAssetId) throw new Error(`Chat ${chatId} has no photo to work from.`);

    await ensureUser(tx, userId);
    await Chat.where({ id: chatId, userId }).updateAll({ updatedAt: new Date() });
    const jobIds = await queueAds(tx, userId, {
      chatId,
      position: last.position + 1,
      prompt,
      sourceAssetId: photo.photoAssetId,
      withPhoto: false,
      requestKey: requestId,
    });
    return { ok: true, jobIds };
  });
}

/** Adds one new attempt of a failed job. Null when there is no such failed job. A repeat adds nothing. */
export async function retryFailedJob(userId: string, generationId: string): Promise<{ jobIds: string[] } | null> {
  return db.transaction(async (tx) => {
    const { Chat, Generation } = tx.orm.public;
    const failed = await Generation.where({ id: generationId, userId, status: "failed" })
      .select("id", "chatId", "messageId", "sourceAssetId", "action", "prompt", "cost", "idempotencyKey")
      .first();
    if (!failed) return null;
    // The lock makes a second click wait, and then find the first one's job.
    const chat = await Chat.where({ id: failed.chatId, userId })
      .where((c) => c.deletedAt.isNull())
      .select("id")
      .forUpdate()
      .first();
    if (!chat) return null;
    const repeat = await Generation.where({ userId, retryOfId: failed.id }).select("id").first();
    if (repeat) return { jobIds: [] };

    await ensureUser(tx, userId);
    const id = randomUUID();
    await Generation.create({
      id,
      userId,
      chatId: failed.chatId,
      messageId: failed.messageId,
      sourceAssetId: failed.sourceAssetId,
      retryOfId: failed.id,
      action: failed.action,
      prompt: failed.prompt,
      status: "queued",
      idempotencyKey: `retry:${failed.id}:${variationNumber(failed.idempotencyKey)}`,
      cost: failed.cost,
      periodStart: await ensurePeriod(tx, userId),
    });
    return { jobIds: [id] };
  });
}

/** Which variation a job is, from the end of its key. Keys without a number count as the first. */
function variationNumber(idempotencyKey: string): number {
  return Number(/:(\d+)$/.exec(idempotencyKey)?.[1] ?? 1);
}

export type ClaimedJob = { prompt: string; variation: number; sourceCloudinaryAssetId: string };

/** Queued to running. Null when another worker has the job or it already ended. */
export async function claimJob(userId: string, id: string): Promise<ClaimedJob | null> {
  const claimed = await db.orm.public.Generation.where({ id, userId, status: "queued" }).updateAndCount({
    status: "running",
    startedAt: new Date(),
  });
  if (claimed === 0) return null;
  const job = await db.orm.public.Generation.where({ id, userId })
    .select("prompt", "idempotencyKey")
    .include("source", (source) => source.select("cloudinaryAssetId"))
    .first();
  if (!job?.source) throw new Error(`Generation ${id} has no source image.`);
  return {
    prompt: job.prompt,
    variation: variationNumber(job.idempotencyKey),
    sourceCloudinaryAssetId: job.source.cloudinaryAssetId,
  };
}

export async function saveTaskId(userId: string, id: string, providerTaskId: string): Promise<void> {
  await db.orm.public.Generation.where({ id, userId, status: "running" }).updateAndCount({ providerTaskId });
}

/** Running to succeeded, with its image. False when the job had already ended. */
export async function completeJob(userId: string, id: string, image: ResultImage): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { Generation, Asset, Chat } = tx.orm.public;
    const done = await Generation.where({ id, userId, status: "running" }).updateAndCount({
      status: "succeeded",
      finishedAt: new Date(),
    });
    if (done === 0) return false;
    const job = await Generation.where({ id, userId }).select("chatId").first();
    if (!job) throw new Error(`Generation ${id} disappeared.`);
    const asset = await Asset.create({ userId, chatId: job.chatId, kind: "generated", generationId: id, ...image });
    // The chat's first finished ad is its chosen one, until the user picks another.
    await Chat.where({ id: job.chatId, userId })
      .where((c) => c.selectedAssetId.isNull())
      .updateAndCount({ selectedAssetId: asset.id });
    return true;
  });
}

/** Ends a job that is still in `from`. False when it had already moved on. */
export async function failJob(
  userId: string,
  id: string,
  from: "queued" | "running",
  failureCode: FailureCode,
): Promise<boolean> {
  const failed = await db.orm.public.Generation.where({ id, userId, status: from }).updateAndCount({
    status: "failed",
    failureCode,
    finishedAt: new Date(),
  });
  return failed > 0;
}
