/**
 * The studio's data reads. Chats are read by the workspace open in
 * the caller's session, and so is usage. A chat that is missing, deleted,
 * older than the plan shows, or in any other workspace comes back as null.
 *
 * Each one starts with `await io()`, which waits for the request. Prisma makes
 * a random id for every query, and Next.js refuses that while prerendering.
 */
import { io } from "next/cache";
import { adFileName, viewSize, signedAdDownloadUrl, signedAdPreviewUrl, type AdCrop } from "@/lib/cloudinary/ad-urls";
import { signedImageUrl } from "@/lib/cloudinary/urls";
import type { Entitlements } from "@/lib/entitlements";
import { formatNextMonth, shorten } from "@/lib/format";
import type { Headline } from "@/lib/headline";
import type { WorkspaceId } from "@/lib/workspace";
import { db } from "@/prisma/db";
import { currentPeriod } from "./credits";
import type { AdView, ChatDetail, ChatSummary, ImageRef, Usage, Variation } from "./studio-types";

type PhotoRow = { publicId: string; width: number; height: number };

/** Signs the URLs of a photo whose owner the query has already checked. */
function toImage(photo: PhotoRow, alt: string, size: "large" | "free" = "large"): ImageRef {
  return {
    src: signedImageUrl(photo.publicId, size),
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

type HeadlineRow = { headline: string | null; headlinePosition: Headline["position"] | null };

/** An ad's picture in one size, with the headline and a file name. The query has already checked the owner. */
function toView(
  image: PhotoRow,
  crop: AdCrop,
  { headline, title, version, size, hd }: { headline: Headline | null; title: string; version: number; size: AdCrop | "16:9"; hd: boolean },
): AdView {
  return {
    src: signedAdPreviewUrl(image, crop, headline, hd),
    downloadSrc: signedAdDownloadUrl(image, crop, headline, adFileName(title, version, size), hd),
    ...viewSize(image, crop, hd),
  };
}

function toHeadline(row: HeadlineRow | null): Headline | null {
  return row?.headline && row.headlinePosition ? { text: row.headline, position: row.headlinePosition } : null;
}

type JobRow = {
  id: string;
  retryOfId: string | null;
  createdAt: Date;
  startedAt: Date | null;
  status: "queued" | "running" | "succeeded" | "failed";
  action: string;
  prompt: string;
  failureCode: string | null;
  source: ({ generationId: string | null } & HeadlineRow) | null;
  results: Array<PhotoRow & HeadlineRow>;
};

type Version = { number: number; from: { id: string; version: number } | null };

/** Each finished ad's version number and parent, by Generation id. A 16 by 9 image is a size, not a version. */
async function findVersions(workspaceId: WorkspaceId, chatId: string): Promise<Map<string, Version>> {
  const ads = await db.orm.public.Asset.where({ workspaceId, chatId, kind: "generated" })
    .where((asset) => asset.generation.some((job) => job.action.neq("fill")))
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

/** title: the chat's, for file names. hd: the plan shows ads at full size. */
type Context = { title: string; hd: boolean; refundedIds: Set<string>; versions: Map<string, Version> };

function toVariation(job: JobRow, { title, hd, refundedIds, versions }: Context): Variation {
  const wideOf = job.action === "fill" ? (job.source?.generationId ?? null) : null;
  switch (job.status) {
    case "queued":
    case "running":
      return { id: job.id, wideOf, status: job.status };
    case "succeeded": {
      const ad = job.results[0];
      const version = versions.get(wideOf ?? job.id);
      if (!ad || !version) throw new Error(`Generation ${job.id} succeeded but has no image.`);
      const headline = toHeadline(wideOf ? job.source : ad);
      const view = (crop: AdCrop, size: AdCrop | "16:9") =>
        toView(ad, crop, { headline, title, version: version.number, size, hd });
      return {
        id: job.id,
        wideOf,
        status: "succeeded",
        image: toImage(ad, wideOf ? "The ad in 16:9" : `${ALT_START[job.action] ?? "Ad for"}: ${shorten(job.prompt, 100)}`, hd ? "large" : "free"),
        original: view("original", wideOf ? "16:9" : "original"),
        crops: wideOf ? null : { "1:1": view("1:1", "1:1"), "4:5": view("4:5", "4:5") },
        headline,
        version: version.number,
        from: version.from,
      };
    }
    case "failed":
      return {
        id: job.id,
        wideOf,
        status: "failed",
        reason: FAILURE_TEXT[job.failureCode ?? ""] ?? "Something went wrong.",
        refunded: refundedIds.has(job.id),
      };
  }
}

/**
 * Which failed jobs the ledger refunded. Jobs from before billing were never charged.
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

/** Chats with their last message before this are hidden. Null shows everything. Call it after io(). */
function historyStart({ historyDays }: Entitlements): Date | null {
  return historyDays === null ? null : new Date(Date.now() - historyDays * 24 * 60 * 60_000);
}

type LiveJob = { id: string; status: "queued" | "running"; since: Date };

/**
 * One reply's tiles, and its jobs that haven't ended with the time each began
 * waiting or running. Null when the message isn't in this workspace.
 */
export async function getMessageVariations(
  workspaceId: WorkspaceId,
  messageId: string,
  entitlements: Entitlements,
): Promise<{ variations: Variation[]; liveJobs: LiveJob[] } | null> {
  await io();
  const since = historyStart(entitlements);
  const jobs = await db.orm.public.Generation.where({ messageId, workspaceId })
    .where((job) => job.chat.some((chat) => chat.deletedAt.isNull()))
    .orderBy([(g) => g.createdAt.asc(), (g) => g.id.asc()])
    .select("id", "chatId", "status", "action", "prompt", "failureCode", "retryOfId", "createdAt", "startedAt")
    .include("chat", (chat) => chat.select("title", "updatedAt"))
    .include("source", (asset) => asset.select("generationId", "headline", "headlinePosition"))
    .include("results", (asset) => asset.select("publicId", "width", "height", "headline", "headlinePosition"))
    .all();
  if (jobs.length === 0) return null;
  if (since && jobs[0].chat && jobs[0].chat.updatedAt < since) return null;
  const liveJobs = jobs.flatMap((job): LiveJob[] =>
    job.status === "queued" || job.status === "running"
      ? [{ id: job.id, status: job.status, since: job.startedAt ?? job.createdAt }]
      : [],
  );
  // After the jobs, so every job that was done by then has its version.
  const [refundedIds, versions] = await Promise.all([findRefunded(jobs), findVersions(workspaceId, jobs[0].chatId)]);
  return { variations: toVariations(jobs, { title: jobs[0].chat?.title ?? "", hd: entitlements.hdDownload, refundedIds, versions }), liveJobs };
}

/** The workspace's chats, newest first, and whether its plan hides older ones. */
export async function listChats(
  workspaceId: WorkspaceId,
  entitlements: Entitlements,
): Promise<{ chats: ChatSummary[]; hasHidden: boolean }> {
  await io();
  const since = historyStart(entitlements);
  const all = db.orm.public.Chat.where({ workspaceId }).where((chat) => chat.deletedAt.isNull());
  const hidden = since && (await all.where((chat) => chat.updatedAt.lt(since)).select("id").first());
  const chats = await (since ? all.where((chat) => chat.updatedAt.gte(since)) : all)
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

  const summaries = chats.map((chat) => {
    const photo = chat.messages[0]?.photo;
    return {
      id: chat.id,
      title: chat.title,
      thumbnail: photo ? toImage(photo, `Product photo for ${chat.title}`) : null,
      updatedAt: chat.updatedAt.toISOString(),
    };
  });
  return { chats: summaries, hasHidden: Boolean(hidden) };
}

/** One chat with its messages, or null when it isn't in this workspace or its plan hides it. `chatId` must be a UUID. */
export async function getChat(
  workspaceId: WorkspaceId,
  chatId: string,
  entitlements: Entitlements,
): Promise<ChatDetail | null> {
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
            .include("source", (asset) => asset.select("generationId", "headline", "headlinePosition"))
            .include("results", (asset) => asset.select("id", "publicId", "width", "height", "headline", "headlinePosition")),
        ),
    )
    .first();
  const since = historyStart(entitlements);
  if (!chat || (since && chat.updatedAt < since)) return null;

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
      variations: toVariations(message.generations, { title: chat.title, hd: entitlements.hdDownload, refundedIds, versions }),
      // A product photo has no Generation, so this is null for new ads.
      changesAdId: message.generations[0]?.source?.generationId ?? null,
    })),
  };
}

/** What the workspace has used and has left this UTC month. No row yet means none used. */
export async function getUsage(workspaceId: WorkspaceId, { plan, generations }: Entitlements): Promise<Usage> {
  await io();
  const period = await db.orm.public.UsagePeriod.first({ workspaceId, periodStart: currentPeriod() });
  const used = period?.used ?? 0;
  // After a downgrade `used` can be above the limit.
  const remaining = Math.max(0, generations - used);
  return { plan, used, limit: generations, remaining, renewsOn: formatNextMonth(new Date()) };
}
