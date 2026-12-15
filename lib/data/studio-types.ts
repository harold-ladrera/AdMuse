/**
 * The shapes the studio reads. Components import only these types, never a
 * data source, so where the data comes from can change in
 * lib/data/studio.ts alone. Times are ISO 8601 strings in UTC.
 */

import type { PlanKey } from "@/lib/entitlements";
import type { Headline } from "@/lib/headline";

export type ImageRef = {
  /** Signed URL, at most 1280 px wide. */
  src: string;
  /** The same image at most 320 px wide. */
  thumbSrc: string;
  alt: string;
  width: number;
  height: number;
};

/** An ad in one size, with its headline drawn on it. Both URLs are signed. */
export type AdView = {
  /** At most 1280 px wide, or 800 px on the long side without HD. */
  src: string;
  /** The same picture at full size with HD, as a PNG file with a readable name. */
  downloadSrc: string;
  width: number;
  height: number;
};

/**
 * One generated image. Status moves queued, running, then succeeded or failed.
 * `wideOf` is the id of the ad a 16 by 9 image belongs to, and null for ads.
 */
export type Variation = { id: string; wideOf: string | null } & (
  | { status: "queued" | "running" }
  | {
      status: "succeeded";
      /** Without the headline, for small tiles. */
      image: ImageRef;
      /** The image in its own shape. */
      original: AdView;
      /** Smart crops. Null for a 16 by 9 image. */
      crops: Record<"1:1" | "4:5", AdView> | null;
      /** Its ad's headline, for a 16 by 9 image. */
      headline: Headline | null;
      /** Counts the chat's finished ads, oldest first. A 16 by 9 image has its ad's number. */
      version: number;
      /** The ad it was changed from. Null for an ad made from the product photo. */
      from: { id: string; version: number } | null;
    }
  | { status: "failed"; reason: string; refunded: boolean }
);

export type VariationStatus = Variation["status"];

export type Message = {
  id: string;
  role: "user" | "assistant";
  /** Clerk user id of who wrote it. Null on replies. */
  senderId: string | null;
  text: string;
  createdAt: string;
  /** The product photo sent with this message. */
  photo: ImageRef | null;
  variations: Variation[];
  /** The ad this reply changes. Null when it makes new ads, or nothing. */
  changesAdId: string | null;
};

export type ChatSummary = {
  id: string;
  title: string;
  /** The product photo, shown in the chat list. */
  thumbnail: ImageRef | null;
  updatedAt: string;
};

export type ChatDetail = ChatSummary & {
  messages: Message[];
  selectedVariationId: string | null;
};

/** This month in the open workspace. */
export type Usage = {
  plan: PlanKey;
  used: number;
  /** 0 in a team without a plan. */
  limit: number;
  remaining: number;
  /** When the next month starts, such as "January 1". */
  renewsOn: string;
};
