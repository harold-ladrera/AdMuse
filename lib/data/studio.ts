/**
 * The studio's data reads. Every function takes the caller's userId and
 * returns only that user's rows: a chat that is missing, deleted or someone
 * else's always comes back as null.
 *
 * Each one starts with `await io()`, which waits for the request. Prisma makes
 * a random id for every query, and Next.js refuses that while prerendering.
 */
import { io } from "next/cache";
import { PLANS } from "@/lib/plans";
import { db } from "@/prisma/db";
import type { ChatDetail, ChatSummary, ImageRef, Usage, Variation } from "./studio-types";

type PhotoRow = { publicId: string; width: number; height: number };

/**
 * Placeholder photos have ids like `samples/<asset id>/ad-perfume` and live in
 * public/studio-samples/. The uploads plan replaces this with signed
 * Cloudinary links.
 */
function photoSrc(publicId: string): string {
  const sample = /^samples\/[^/]+\/([a-z0-9-]+)$/.exec(publicId);
  if (!sample) throw new Error("Only sample photos can be shown until uploads are built.");
  return `/studio-samples/${sample[1]}.png`;
}

function toImage(photo: PhotoRow, alt: string): ImageRef {
  return { src: photoSrc(photo.publicId), alt, width: photo.width, height: photo.height };
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** The sentence for each Generation.failureCode. */
const FAILURE_TEXT: Record<string, string> = {
  provider_refused: "The image service refused the request.",
  timed_out: "It took too long, so we stopped it.",
};

type JobRow = {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  prompt: string;
  failureCode: string | null;
  results: PhotoRow[];
};

function toVariation(job: JobRow): Variation {
  switch (job.status) {
    case "queued":
    case "running":
      return { id: job.id, status: job.status };
    case "succeeded": {
      const ad = job.results[0];
      if (!ad) throw new Error(`Generation ${job.id} succeeded but has no image.`);
      return { id: job.id, status: "succeeded", image: toImage(ad, `Ad for: ${shorten(job.prompt, 100)}`) };
    }
    case "failed":
      return {
        id: job.id,
        status: "failed",
        reason: FAILURE_TEXT[job.failureCode ?? ""] ?? "Something went wrong.",
        // Failing and refunding happen in one transaction, so failed always means refunded.
        refunded: true,
      };
  }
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
            .select("id", "status", "prompt", "failureCode", "retryOfId")
            .include("results", (asset) => asset.select("id", "publicId", "width", "height")),
        ),
    )
    .first();
  if (!chat) return null;

  const jobs = chat.messages.flatMap((message) => message.generations);
  // "Try again" adds a job, and only the latest attempt shows.
  const retried = new Set(jobs.map((job) => job.retryOfId));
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
      variations: message.generations.filter((job) => !retried.has(job.id)).map(toVariation),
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
