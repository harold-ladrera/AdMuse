/**
 * The studio's data reads. Chats are read by the workspace open in
 * the caller's session, and usage by user. A chat that is missing, deleted or
 * in any other workspace always comes back as null.
 *
 * Each one starts with `await io()`, which waits for the request. Prisma makes
 * a random id for every query, and Next.js refuses that while prerendering.
 */
import { io } from "next/cache";
import { signedDownloadUrl, signedImageUrl } from "@/lib/cloudinary/urls";
import { shorten } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import type { WorkspaceId } from "@/lib/workspace";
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
  not_found: "We couldn't find that in the ad. Describe it another way.",
  timed_out: "It took too long, so we stopped it.",
};

const ALT_START: Record<string, string> = {
  edit: "Ad edited with",
  background: "Ad with a new background",
  remove: "Ad after removing",
};

type JobRow = {
  id: string;
  retryOfId: string | null;
  createdAt: Date;
  startedAt: Date | null;
  status: "queued" | "running" | "succeeded" | "failed";
  action: string;
  prompt: string;
  failureCode: string | null;
  results: Array<PhotoRow & { format: string }>;
};

type Version = { number: number; from: { id: string; version: number } | null };

/** Each finished ad's version number and parent, by Generation id. */
async function findVersions(workspaceId: WorkspaceId, chatId: string): Promise<Map<string, Version>> {
  const ads = await db.orm.public.Asset.where({ workspaceId, chatId, kind: "generated" })
    .orderBy([(a) => a.createdAt.asc(), (a) => a.id.asc()])
    .select("id", "generationId", "parentId")
    .all();
  const refs = new Map(ads.map((ad, index) => [ad.id, { id: ad.generationId ?? "", version: index + 1 }]));
  return new Map(
    ads.map((ad, index) => [
      ad.generationId ?? "",
      { number: index + 1, from: (ad.parentId && refs.get(ad.parentId)) || null },
    ]),
  );
}

type Context = { refundedIds: Set<string>; versions: Map<string, Version> };

function toVariation(job: JobRow, { refundedIds, versions }: Context): Variation {
  switch (job.status) {
    case "queued":
    case "running":
      return { id: job.id, status: job.status };
    case "succeeded": {
      const ad = job.results[0];
      const version = versions.get(job.id);
      if (!ad || !version) throw new Error(`Generation ${job.id} succeeded but has no image.`);
      return {
        id: job.id,
        status: "succeeded",
        image: toImage(ad, `${ALT_START[job.action] ?? "Ad for"}: ${shorten(job.prompt, 100)}`),
        downloadSrc: signedDownloadUrl(ad.publicId, ad.format, `admuse-${job.id}`),
        version: version.number,
        from: version.from,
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

/**
 * Which failed jobs the ledger refunded. Jobs made before billing were never charged.
 * The caller has checked the jobs' workspace: teammates' entries have different users.
 */
async function findRefunded(jobs: JobRow[]): Promise<Set<string>> {
  const failedIds = jobs.filter((job) => job.status === "failed").map((job) => job.id);
  if (failedIds.length === 0) return new Set();
  const refunds = await db.orm.public.CreditEntry.where({ reason: "refund" })
    .where((entry) => entry.generationId.in(failedIds))
    .select("generationId")
    .all();
  return new Set(refunds.map((entry) => entry.generationId));
}

/** A message's tiles: the latest attempt of each job, in the place of the first one. */
function toVariations(jobs: JobRow[], context: Context): Variation[] {
  const retryOf = new Map(jobs.filter((job) => job.retryOfId).map((job) => [job.retryOfId, job]));
  return jobs
    .filter((job) => !job.retryOfId)
    .map((job) => {
      let latest = job;
      for (let next = retryOf.get(latest.id); next; next = retryOf.get(latest.id)) latest = next;
      return toVariation(latest, context);
    });
}

type LiveJob = { id: string; status: "queued" | "running"; since: Date };

/**
 * One reply's tiles, and its jobs that haven't ended with the time each began
 * waiting or running. Null when the message isn't in this workspace.
 */
export async function getMessageVariations(
  workspaceId: WorkspaceId,
  messageId: string,
): Promise<{ variations: Variation[]; liveJobs: LiveJob[] } | null> {
  await io();
  const jobs = await db.orm.public.Generation.where({ messageId, workspaceId })
    .where((job) => job.chat.some((chat) => chat.deletedAt.isNull()))
    .orderBy([(g) => g.createdAt.asc(), (g) => g.id.asc()])
    .select("id", "chatId", "status", "action", "prompt", "failureCode", "retryOfId", "createdAt", "startedAt")
    .include("results", (asset) => asset.select("publicId", "width", "height", "format"))
    .all();
  if (jobs.length === 0) return null;
  const liveJobs = jobs.flatMap((job): LiveJob[] =>
    job.status === "queued" || job.status === "running"
      ? [{ id: job.id, status: job.status, since: job.startedAt ?? job.createdAt }]
      : [],
  );
  // After the jobs, so every job that was done by then has its version.
  const [refundedIds, versions] = await Promise.all([findRefunded(jobs), findVersions(workspaceId, jobs[0].chatId)]);
  return { variations: toVariations(jobs, { refundedIds, versions }), liveJobs };
}

/** The workspace's chats, newest first. */
export async function listChats(workspaceId: WorkspaceId): Promise<ChatSummary[]> {
  await io();
  const chats = await db.orm.public.Chat.where({ workspaceId })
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

/** One chat with its messages, or null when it isn't in this workspace. `chatId` must be a UUID. */
export async function getChat(workspaceId: WorkspaceId, chatId: string): Promise<ChatDetail | null> {
  await io();
  const chat = await db.orm.public.Chat.where({ id: chatId, workspaceId })
    .where((c) => c.deletedAt.isNull())
    .select("id", "title", "updatedAt", "selectedAssetId")
    .include("messages", (message) =>
      message
        .orderBy((m) => m.position.asc())
        .select("id", "role", "senderId", "text", "createdAt")
        .include("photo", (photo) => photo.select("publicId", "width", "height"))
        .include("generations", (job) =>
          job
            .orderBy([(g) => g.createdAt.asc(), (g) => g.id.asc()])
            .select("id", "status", "action", "prompt", "failureCode", "retryOfId", "createdAt", "startedAt")
            .include("source", (asset) => asset.select("generationId"))
            .include("results", (asset) => asset.select("id", "publicId", "width", "height", "format")),
        ),
    )
    .first();
  if (!chat) return null;

  const jobs = chat.messages.flatMap((message) => message.generations);
  const [refundedIds, versions] = await Promise.all([findRefunded(jobs), findVersions(workspaceId, chat.id)]);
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
      senderId: message.senderId,
      text: message.text,
      createdAt: message.createdAt.toISOString(),
      photo: message.photo ? toImage(message.photo, `Product photo for ${chat.title}`) : null,
      variations: toVariations(message.generations, { refundedIds, versions }),
      // A product photo has no Generation, so this is null for new ads.
      changesAdId: message.generations[0]?.source?.generationId ?? null,
    })),
  };
}

/** Generations the user has used and has left this UTC month, wherever they made them. No row yet means none used. */
export async function getUsage(userId: string): Promise<Usage> {
  await io();
  const periodStart = `${new Date().toISOString().slice(0, 7)}-01`;
  const period = await db.orm.public.UsagePeriod.first({ userId, periodStart });
  const used = period?.used ?? 0;
  // Everyone counts as Free until the billing plan adds lib/entitlements.ts.
  const limit = PLANS.free.generations;
  return { plan: "free", used, limit, remaining: Math.max(0, limit - used) };
}
