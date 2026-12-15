/**
 * The studio's data reads. Every function takes the caller's userId and
 * returns only that user's rows: a chat that is missing, deleted or someone
 * else's always comes back as null.
 *
 * Each one starts with `await io()`, which waits for the request. Prisma makes
 * a random id for every query, and Next.js refuses that while prerendering.
 */
import { io } from "next/cache";
import { signedDownloadUrl, signedImageUrl } from "@/lib/cloudinary/urls";
import { shorten } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { db } from "@/prisma/db";
import type { ChatDetail, ChatSummary, ImageRef, Usage, Variation } from "./studio-types";

type PhotoRow = { publicId: string; width: number; height: number };

/** Signs the URLs of a photo whose owner the query has already checked. */
function toImage(photo: PhotoRow, alt: string): ImageRef {
  return {
    src: signedImageUrl(photo.publicId, "large"),
    thumbSrc: signedImageUrl(photo.publicId, "thumb"),
    alt,
    width: photo.width,
    height: photo.height,
  };
}

/** The sentence for each Generation.failureCode. */
const FAILURE_TEXT: Record<string, string> = {
  provider_refused: "The image service refused this prompt. Try different words.",
  timed_out: "It took too long, so we stopped it.",
};

type JobRow = {
  id: string;
  retryOfId: string | null;
  createdAt: Date;
  startedAt: Date | null;
  status: "queued" | "running" | "succeeded" | "failed";
  prompt: string;
  failureCode: string | null;
  results: Array<PhotoRow & { format: string }>;
};

function toVariation(job: JobRow, refundedIds: Set<string>): Variation {
  switch (job.status) {
    case "queued":
    case "running":
      return { id: job.id, status: job.status };
    case "succeeded": {
      const ad = job.results[0];
      if (!ad) throw new Error(`Generation ${job.id} succeeded but has no image.`);
      return {
        id: job.id,
        status: "succeeded",
        image: toImage(ad, `Ad for: ${shorten(job.prompt, 100)}`),
        downloadSrc: signedDownloadUrl(ad.publicId, ad.format, `admuse-${job.id}`),
      };
    }
    case "failed":
      return {
        id: job.id,
        status: "failed",
        reason: FAILURE_TEXT[job.failureCode ?? ""] ?? "Something went wrong.",
        refunded: refundedIds.has(job.id),
      };
  }
}

/** Which failed jobs the ledger refunded. Jobs made before billing were never charged. */
async function findRefunded(userId: string, jobs: JobRow[]): Promise<Set<string>> {
  const failedIds = jobs.filter((job) => job.status === "failed").map((job) => job.id);
  if (failedIds.length === 0) return new Set();
  const refunds = await db.orm.public.CreditEntry.where({ userId, reason: "refund" })
    .where((entry) => entry.generationId.in(failedIds))
    .select("generationId")
    .all();
  return new Set(refunds.map((entry) => entry.generationId));
}

/** A message's tiles: the latest attempt of each job, in the place of the first one. */
function toVariations(jobs: JobRow[], refundedIds: Set<string>): Variation[] {
  const retryOf = new Map(jobs.filter((job) => job.retryOfId).map((job) => [job.retryOfId, job]));
  return jobs
    .filter((job) => !job.retryOfId)
    .map((job) => {
      let latest = job;
      for (let next = retryOf.get(latest.id); next; next = retryOf.get(latest.id)) latest = next;
      return toVariation(latest, refundedIds);
    });
}

type LiveJob = { id: string; status: "queued" | "running"; since: Date };

/**
 * One reply's tiles, and its jobs that haven't ended with the time each began
 * waiting or running. Null when the message isn't the user's.
 */
export async function getMessageVariations(
  userId: string,
  messageId: string,
): Promise<{ variations: Variation[]; liveJobs: LiveJob[] } | null> {
  await io();
  const jobs = await db.orm.public.Generation.where({ messageId, userId })
    .where((job) => job.chat.some((chat) => chat.deletedAt.isNull()))
    .orderBy([(g) => g.createdAt.asc(), (g) => g.id.asc()])
    .select("id", "status", "prompt", "failureCode", "retryOfId", "createdAt", "startedAt")
    .include("results", (asset) => asset.select("publicId", "width", "height", "format"))
    .all();
  if (jobs.length === 0) return null;
  const liveJobs = jobs.flatMap((job): LiveJob[] =>
    job.status === "queued" || job.status === "running"
      ? [{ id: job.id, status: job.status, since: job.startedAt ?? job.createdAt }]
      : [],
  );
  return { variations: toVariations(jobs, await findRefunded(userId, jobs)), liveJobs };
}

/** The user's chats, newest first. */
export async function listChats(userId: string): Promise<ChatSummary[]> {
  await io();
  const chats = await db.orm.public.Chat.where({ userId })
    .where((chat) => chat.deletedAt.isNull())
    .orderBy((chat) => chat.updatedAt.desc())
    .select("id", "title", "updatedAt")
    .include("messages", (message) =>
      message
        .where((m) => m.photoAssetId.isNotNull())
        .orderBy((m) => m.position.asc())
        .limit(1)
        .select("id")
        .include("photo", (photo) => photo.select("publicId", "width", "height")),
    )
    .all();

  return chats.map((chat) => {
    const photo = chat.messages[0]?.photo;
    return {
      id: chat.id,
      title: chat.title,
      thumbnail: photo ? toImage(photo, `Product photo for ${chat.title}`) : null,
      updatedAt: chat.updatedAt.toISOString(),
    };
  });
}

/** One chat with its messages, or null when it isn't the user's. `chatId` must be a UUID. */
export async function getChat(userId: string, chatId: string): Promise<ChatDetail | null> {
  await io();
  const chat = await db.orm.public.Chat.where({ id: chatId, userId })
    .where((c) => c.deletedAt.isNull())
    .select("id", "title", "updatedAt", "selectedAssetId")
    .include("messages", (message) =>
      message
        .orderBy((m) => m.position.asc())
        .select("id", "role", "text", "createdAt")
        .include("photo", (photo) => photo.select("publicId", "width", "height"))
        .include("generations", (job) =>
          job
            .orderBy([(g) => g.createdAt.asc(), (g) => g.id.asc()])
            .select("id", "status", "prompt", "failureCode", "retryOfId", "createdAt", "startedAt")
            .include("results", (asset) => asset.select("id", "publicId", "width", "height", "format")),
        ),
    )
    .first();
  if (!chat) return null;

  const jobs = chat.messages.flatMap((message) => message.generations);
  const refundedIds = await findRefunded(userId, jobs);
  const selected = jobs.find((job) => job.results.some((asset) => asset.id === chat.selectedAssetId));
  const photo = chat.messages.find((message) => message.photo)?.photo;

  return {
    id: chat.id,
    title: chat.title,
    thumbnail: photo ? toImage(photo, `Product photo for ${chat.title}`) : null,
    updatedAt: chat.updatedAt.toISOString(),
    selectedVariationId: selected?.id ?? null,
    messages: chat.messages.map((message) => ({
      id: message.id,
      role: message.role,
      text: message.text,
      createdAt: message.createdAt.toISOString(),
      photo: message.photo ? toImage(message.photo, `Product photo for ${chat.title}`) : null,
      variations: toVariations(message.generations, refundedIds),
    })),
  };
}

/** Generations used and left this UTC month. No row yet means none used. */
export async function getUsage(userId: string): Promise<Usage> {
  await io();
  const periodStart = `${new Date().toISOString().slice(0, 7)}-01`;
  const period = await db.orm.public.UsagePeriod.first({ userId, periodStart });
  const used = period?.used ?? 0;
  // Everyone counts as Free until the billing plan adds lib/entitlements.ts.
  const limit = PLANS.free.generations;
  return { plan: "free", used, limit, remaining: Math.max(0, limit - used) };
}
