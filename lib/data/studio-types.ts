/**
 * The shapes the studio reads. Components import only these types, never a
 * data source, so where the data comes from can change in
 * lib/data/studio.ts alone. Times are ISO 8601 strings in UTC.
 */

export type ImageRef = {
  /** Signed URL, at most 1280 px wide. */
  src: string;
  /** The same image at most 320 px wide. */
  thumbSrc: string;
  alt: string;
  width: number;
  height: number;
};

/** One generated image. Status moves queued, running, then succeeded or failed. */
export type Variation =
  | { id: string; status: "queued" | "running" }
  | {
      id: string;
      status: "succeeded";
      image: ImageRef;
      downloadSrc: string;
      /** Counts the chat's finished ads, oldest first. */
      version: number;
      /** The ad it was changed from. Null for an ad made from the product photo. */
      from: { id: string; version: number } | null;
    }
  | { id: string; status: "failed"; reason: string; refunded: boolean };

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

export type Usage = {
  plan: "free" | "pro";
  used: number;
  limit: number;
  remaining: number;
};
