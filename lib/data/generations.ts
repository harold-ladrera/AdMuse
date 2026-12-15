/**
 * The job queue: one Generation row is one image. Every function filters by
 * the workspace that owns the chat, and every status change checks the status
 * it expects, so two workers can't both finish a job. New jobs also record the
 * user who asked.
 *
 * New jobs are charged to the workspace in the transaction that queues them,
 * and refunded in the one that fails them. Each function first looks for a
 * repeat of the same request, because the first one may have spent the last
 * generations.
 */
import { randomUUID } from "node:crypto";
import { EDITS, FILL, type EditAction } from "@/lib/actions/edits";
import type { ResultImage } from "@/lib/cloudinary/generations";
import type { Headline } from "@/lib/headline";
import type { Entitlements, Member } from "@/lib/entitlements";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";
import { charge, NotEnoughLeft, refund } from "./credits";
import { isUniqueViolation } from "./errors";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type FailureCode = "provider_refused" | "provider_unavailable" | "not_found" | "timed_out";

/** Thrown to undo the whole transaction: the account is being deleted. */
class AccountDeleting extends Error {}

/** Adds the user's row with their first write. An account being deleted can't start work. */
export async function ensureUser(tx: Tx, userId: string): Promise<void> {
  const user = await tx.orm.public.User.upsert({ create: { id: userId }, update: { id: userId } });
  if (user.deletedAt) throw new AccountDeleting("This account is being deleted, so it can't start new work.");
}

type AdRequest = {
  chatId: string;
  position: number;
  prompt: string;
  /** How many ads to make. */
  count: number;
  sourceAssetId: string;
  /** Only when this message brings the photo. Later messages carry on with it. */
  withPhoto: boolean;
  requestKey: string;
};

/** Adds a message pair whose reply makes new ads from a photo. Returns the job ids. */
export function queueAds(tx: Tx, member: Member, { withPhoto, ...request }: AdRequest): Promise<string[]> {
  return queueJobs(tx, member, {
    ...request,
    action: "generate",
    text: request.prompt,
    photoAssetId: withPhoto ? request.sourceAssetId : null,
    reply: `Here are ${request.count} takes on your ad.`,
    cost: 1,
  });
}

type JobRequest = Omit<AdRequest, "withPhoto"> & {
  action: "generate" | EditAction | "fill";
  /** What the user's message says. `prompt` is only their own words. */
  text: string;
  photoAssetId: string | null;
  reply: string;
  cost: number;
};

/** Charges the jobs, then adds the user's message, AdMuse's reply and the reply's queued jobs. Returns the job ids. */
async function queueJobs(tx: Tx, { userId, workspaceId, entitlements }: Member, request: JobRequest): Promise<string[]> {
  const { chatId, position, action, prompt, sourceAssetId, requestKey, count, cost } = request;
  const { Message, Generation } = tx.orm.public;
  const jobIds = Array.from({ length: count }, () => randomUUID());
  const periodStart = await charge(tx, workspaceId, entitlements.generations, jobIds.map((id) => ({ id, cost })));
  await Message.create({ chatId, position, role: "user", senderId: userId, text: request.text, photoAssetId: request.photoAssetId });
  const reply = await Message.create({ chatId, position: position + 1, role: "assistant", text: request.reply });

  for (const [index, id] of jobIds.entries()) {
    const variation = index + 1;
    await Generation.create({
      id,
      workspaceId,
      userId,
      chatId,
      messageId: reply.id,
      sourceAssetId,
      action,
      prompt,
      status: "queued",
      idempotencyKey: `${requestKey}:${variation}`,
      cost,
      periodStart,
      // One millisecond apart, so the tiles keep their order.
      createdAt: new Date(Date.now() + variation),
    });
  }
  return jobIds;
}

export type SendResult =
  | { ok: true; jobIds: string[] }
  /** missing: no such chat, or no such ad in it, in this workspace. busy: its last ads aren't done. */
  | { ok: false; reason: "missing" }
  | { ok: false; reason: "busy" }
  | NotAllowed;

/**
 * Not allowed, and nothing was made or charged. variations: more ads than one prompt may make.
 * limit: not enough left. deleting: the user is deleting their account.
 */
export type NotAllowed =
  | { ok: false; reason: "deleting" }
  | { ok: false; reason: "variations"; max: number }
  | { ok: false; reason: "limit"; needed: number; left: number };

export function checkVariations(count: number, { maxVariations }: Entitlements): NotAllowed | null {
  return count > maxVariations ? { ok: false, reason: "variations", max: maxVariations } : null;
}

/** Runs a transaction that charges. When it isn't allowed it has been undone, and this is the answer. */
export async function orNotEnough<T>(work: () => Promise<T>): Promise<T | NotAllowed> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof NotEnoughLeft) return { ok: false, reason: "limit", needed: error.needed, left: error.left };
    if (error instanceof AccountDeleting) return { ok: false, reason: "deleting" };
    throw error;
  }
}

/**
 * Locks a chat for one send, until the transaction ends, so two sends, also
 * from two teammates, can't take the same position or both find it idle. Gives the next position, or the answer
 * when the send can't go on or is a repeat.
 */
async function openForSend(
  tx: Tx,
  { userId, workspaceId }: Member,
  { chatId, requestId }: { chatId: string; requestId: string },
): Promise<{ position: number } | { answer: SendResult }> {
  const { Chat, Message, Generation } = tx.orm.public;
  const chat = await Chat.where({ id: chatId, workspaceId })
    .where((c) => c.deletedAt.isNull())
    .select("id")
    .forUpdate()
    .first();
  if (!chat) return { answer: { ok: false, reason: "missing" } };

  const repeat = await Generation.where({ userId, chatId, idempotencyKey: `${requestId}:1` }).select("id").first();
  if (repeat) return { answer: { ok: true, jobIds: [] } };

  const live = await Generation.where({ workspaceId, chatId })
    .where((job) => job.status.in(["queued", "running"]))
    .select("id")
    .first();
  if (live) return { answer: { ok: false, reason: "busy" } };

  const last = await Message.where({ chatId }).orderBy((m) => m.position.desc()).select("position").first();
  if (!last) throw new Error(`Chat ${chatId} has no messages.`);
  return { position: last.position + 1 };
}

/** Saves a prompt in an existing chat and queues its ads. The same requestId again changes nothing. */
export async function sendPromptToChat(
  member: Member,
  { chatId, requestId, prompt, count }: { chatId: string; requestId: string; prompt: string; count: number },
): Promise<SendResult> {
  const tooMany = checkVariations(count, member.entitlements);
  if (tooMany) return tooMany;
  return orNotEnough(() => db.transaction(async (tx): Promise<SendResult> => {
    const { Chat, Message } = tx.orm.public;
    const opened = await openForSend(tx, member, { chatId, requestId });
    if ("answer" in opened) return opened.answer;

    const photo = await Message.where({ chatId })
      .where((m) => m.photoAssetId.isNotNull())
      .orderBy((m) => m.position.desc())
      .select("photoAssetId")
      .first();
    if (!photo?.photoAssetId) throw new Error(`Chat ${chatId} has no photo to work from.`);

    await ensureUser(tx, member.userId);
    await Chat.where({ id: chatId, workspaceId: member.workspaceId }).updateAll({ updatedAt: new Date() });
    const jobIds = await queueAds(tx, member, {
      chatId,
      position: opened.position,
      prompt,
      count,
      sourceAssetId: photo.photoAssetId,
      withPhoto: false,
      requestKey: requestId,
    });
    return { ok: true, jobIds };
  }));
}

/**
 * The image of a finished ad, named by its job, when it is in this workspace and this chat.
 * A 16 by 9 image isn't an ad of its own, so it is never found here.
 */
async function findAd(
  tx: Tx,
  workspaceId: WorkspaceId,
  chatId: string,
  generationId: string,
): Promise<{ id: string } | null> {
  return tx.orm.public.Asset.where({ workspaceId, chatId, generationId, kind: "generated" })
    .where((asset) => asset.generation.some((job) => job.action.neq("fill")))
    .select("id")
    .first();
}

/**
 * Queues one new version of a finished ad, which also becomes the chat's chosen
 * ad. `adId` is the ad's Generation id. The same requestId again changes nothing.
 */
export async function queueEdit(
  member: Member,
  request: { chatId: string; requestId: string; adId: string; action: EditAction; prompt: string },
): Promise<SendResult> {
  const { chatId, requestId, adId, action, prompt } = request;
  return orNotEnough(() => db.transaction(async (tx): Promise<SendResult> => {
    const opened = await openForSend(tx, member, { chatId, requestId });
    if ("answer" in opened) return opened.answer;
    const source = await findAd(tx, member.workspaceId, chatId, adId);
    if (!source) return { ok: false, reason: "missing" };

    await ensureUser(tx, member.userId);
    await tx.orm.public.Chat.where({ id: chatId, workspaceId: member.workspaceId }).updateAll({
      updatedAt: new Date(),
      selectedAssetId: source.id,
    });
    const rules = EDITS[action];
    const jobIds = await queueJobs(tx, member, {
      chatId,
      position: opened.position,
      action,
      prompt,
      text: rules.message(prompt),
      photoAssetId: null,
      reply: rules.reply,
      sourceAssetId: source.id,
      requestKey: requestId,
      count: 1,
      cost: rules.cost,
    });
    return { ok: true, jobIds };
  }));
}

/**
 * Queues the 16 by 9 image of a finished ad, once per ad. When the ad already
 * has one, or one on its way, nothing is added, whoever asked for it. The
 * unique index on live fills backs this up.
 */
export async function queueFill(
  member: Member,
  { chatId, requestId, adId }: { chatId: string; requestId: string; adId: string },
): Promise<SendResult> {
  return orNotEnough(() => db.transaction(async (tx): Promise<SendResult> => {
    const { Chat, Generation } = tx.orm.public;
    const opened = await openForSend(tx, member, { chatId, requestId });
    const isBusy = "answer" in opened && !opened.answer.ok && opened.answer.reason === "busy";
    if ("answer" in opened && !isBusy) return opened.answer;
    const source = await findAd(tx, member.workspaceId, chatId, adId);
    if (!source) return { ok: false, reason: "missing" };
    // Before "busy", because the job that keeps the chat busy may be this very fill.
    const existing = await Generation.where({ workspaceId: member.workspaceId, sourceAssetId: source.id, action: "fill" })
      .where((job) => job.status.neq("failed"))
      .select("id")
      .first();
    if (existing) return { ok: true, jobIds: [] };
    if ("answer" in opened) return opened.answer;

    await ensureUser(tx, member.userId);
    await Chat.where({ id: chatId, workspaceId: member.workspaceId }).updateAll({ updatedAt: new Date() });
    const jobIds = await queueJobs(tx, member, {
      chatId,
      position: opened.position,
      action: "fill",
      prompt: FILL.prompt,
      text: FILL.prompt,
      photoAssetId: null,
      reply: FILL.reply,
      sourceAssetId: source.id,
      requestKey: requestId,
      count: 1,
      cost: FILL.cost,
    });
    return { ok: true, jobIds };
  }));
}

/**
 * Sets or removes (null) a finished ad's headline. The image stays as it is:
 * the headline is drawn by the signed URL. False when there is no such ad in
 * this workspace and chat.
 */
export async function setHeadline(
  workspaceId: WorkspaceId,
  chatId: string,
  adId: string,
  headline: Headline | null,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { Chat, Asset } = tx.orm.public;
    const chat = await Chat.where({ id: chatId, workspaceId })
      .where((c) => c.deletedAt.isNull())
      .select("id")
      .first();
    const ad = chat && (await findAd(tx, workspaceId, chatId, adId));
    if (!ad) return false;
    const changed = await Asset.where({ id: ad.id, workspaceId }).updateAndCount({
      headline: headline?.text ?? null,
      headlinePosition: headline?.position ?? null,
    });
    return changed > 0;
  });
}

/** Makes a finished ad the chat's chosen one. False when there is no such ad in this workspace and chat. */
export async function chooseAd(workspaceId: WorkspaceId, chatId: string, adId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const ad = await findAd(tx, workspaceId, chatId, adId);
    if (!ad) return false;
    const chosen = await tx.orm.public.Chat.where({ id: chatId, workspaceId })
      .where((c) => c.deletedAt.isNull())
      .updateAndCount({ selectedAssetId: ad.id });
    return chosen > 0;
  });
}

/**
 * Adds one new attempt of a failed job, charged like any job.
 * A repeat adds nothing, also from a teammate.
 */
export async function retryFailedJob(member: Member, generationId: string): Promise<SendResult> {
  try {
    return await orNotEnough(() => addRetry(member, generationId));
  } catch (error) {
    // The ad got its 16 by 9 image from another job since this one failed.
    if (isUniqueViolation(error)) return { ok: true, jobIds: [] };
    throw error;
  }
}

async function addRetry(
  { userId, workspaceId, entitlements }: Member,
  generationId: string,
): Promise<SendResult> {
  return db.transaction(async (tx): Promise<SendResult> => {
    const { Chat, Generation } = tx.orm.public;
    const failed = await Generation.where({ id: generationId, workspaceId, status: "failed" })
      .select("id", "chatId", "messageId", "sourceAssetId", "action", "prompt", "cost", "idempotencyKey")
      .first();
    if (!failed) return { ok: false, reason: "missing" };
    // The lock makes a second click wait, and then find the first one's job.
    const chat = await Chat.where({ id: failed.chatId, workspaceId })
      .where((c) => c.deletedAt.isNull())
      .select("id")
      .forUpdate()
      .first();
    if (!chat) return { ok: false, reason: "missing" };
    const repeat = await Generation.where({ workspaceId, retryOfId: failed.id }).select("id").first();
    if (repeat) return { ok: true, jobIds: [] };

    await ensureUser(tx, userId);
    const id = randomUUID();
    const periodStart = await charge(tx, workspaceId, entitlements.generations, [{ id, cost: failed.cost }]);
    await Generation.create({
      id,
      workspaceId,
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
      periodStart,
    });
    return { ok: true, jobIds: [id] };
  });
}

/** Which variation a job is, from the end of its key. Keys without a number count as the first. */
function variationNumber(idempotencyKey: string): number {
  return Number(/:(\d+)$/.exec(idempotencyKey)?.[1] ?? 1);
}

export type ClaimedJob = {
  action: "generate" | EditAction | "fill";
  prompt: string;
  variation: number;
  source: { publicId: string; cloudinaryAssetId: string; width: number; height: number; format: string };
};

/** Queued to running. Null when another worker has the job or it already ended. */
export async function claimJob(workspaceId: WorkspaceId, id: string): Promise<ClaimedJob | null> {
  const claimed = await db.orm.public.Generation.where({ id, workspaceId, status: "queued" }).updateAndCount({
    status: "running",
    startedAt: new Date(),
  });
  if (claimed === 0) return null;
  const job = await db.orm.public.Generation.where({ id, workspaceId })
    .select("action", "prompt", "idempotencyKey")
    .include("source", (source) => source.select("publicId", "cloudinaryAssetId", "width", "height", "format"))
    .first();
  if (!job?.source) throw new Error(`Generation ${id} has no source image.`);
  return {
    action: job.action,
    prompt: job.prompt,
    variation: variationNumber(job.idempotencyKey),
    source: job.source,
  };
}

/** The public id of the ad a Remove job works on. Null for other jobs. */
export async function findRemoveSource(workspaceId: WorkspaceId, id: string): Promise<string | null> {
  const job = await db.orm.public.Generation.where({ id, workspaceId, action: "remove" })
    .select("id")
    .include("source", (source) => source.select("publicId"))
    .first();
  return job?.source?.publicId ?? null;
}

export async function saveTaskId(workspaceId: WorkspaceId, id: string, providerTaskId: string): Promise<void> {
  await db.orm.public.Generation.where({ id, workspaceId, status: "running" }).updateAndCount({ providerTaskId });
}

/**
 * Running to succeeded, with its image. A changed ad is a new version: it points
 * at the ad it came from and starts with that ad's headline. A 16 by 9 image
 * points at its ad too, but uses the ad's own headline and is never the chosen
 * ad. False when the job had already ended.
 */
export async function completeJob(workspaceId: WorkspaceId, id: string, image: ResultImage): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { Generation, Asset, Chat } = tx.orm.public;
    const done = await Generation.where({ id, workspaceId, status: "running" }).updateAndCount({
      status: "succeeded",
      finishedAt: new Date(),
    });
    if (done === 0) return false;
    const job = await Generation.where({ id, workspaceId })
      .select("chatId", "action", "sourceAssetId")
      .include("source", (source) => source.select("headline", "headlinePosition"))
      .first();
    if (!job) throw new Error(`Generation ${id} disappeared.`);
    const parentId = job.action === "generate" ? null : job.sourceAssetId;
    const isWide = job.action === "fill";
    const headlineFrom = parentId && !isWide ? job.source : null;
    const asset = await Asset.create({
      workspaceId,
      chatId: job.chatId,
      kind: "generated",
      generationId: id,
      parentId,
      headline: headlineFrom?.headline ?? null,
      headlinePosition: headlineFrom?.headlinePosition ?? null,
      ...image,
    });
    if (isWide) return true;
    // A new version takes over from its parent, unless the user picked another ad meanwhile.
    if (parentId) {
      await Chat.where({ id: job.chatId, workspaceId, selectedAssetId: parentId }).updateAndCount({ selectedAssetId: asset.id });
    }
    // The chat's first finished ad is its chosen one.
    await Chat.where({ id: job.chatId, workspaceId })
      .where((c) => c.selectedAssetId.isNull())
      .updateAndCount({ selectedAssetId: asset.id });
    return true;
  });
}

/**
 * Ends a job that is still in `from` and gives back what it cost. False when
 * it had already moved on, so a job is never refunded twice.
 */
export async function failJob(
  workspaceId: WorkspaceId,
  id: string,
  from: "queued" | "running",
  failureCode: FailureCode,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const failed = await tx.orm.public.Generation.where({ id, workspaceId, status: from }).updateAndCount({
      status: "failed",
      failureCode,
      finishedAt: new Date(),
    });
    if (failed === 0) return false;
    await refund(tx, id);
    return true;
  });
}
