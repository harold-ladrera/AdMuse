/**
 * The shapes the studio reads. Components import only these types, never a
 * data source, so the sample data can be swapped for the database by
 * changing lib/data/studio.ts alone. Times are ISO 8601 strings in UTC.
 */

export type ImageRef = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

/** One generated image. Status moves queued, running, then succeeded or failed. */
export type Variation =
  | { id: string; status: "queued" | "running" }
  | { id: string; status: "succeeded"; image: ImageRef }
  | { id: string; status: "failed"; reason: string; refunded: boolean };

export type VariationStatus = Variation["status"];

export type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  variations: Variation[];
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
