/**
 * Sample data for the studio until the database exists (plan 02).
 * Only lib/data/studio.ts may import this file. The photos are placeholders
 * cropped from prompt-assets/admuse-studio.png.
 *
 * Dev switches, read from .env:
 *   SAMPLE_DELAY_MS=3000  slows every read, to see the loading states
 *   SAMPLE_FAIL=1         makes every read throw, to see the error state
 */
import type { ChatDetail, ImageRef, Usage } from "../studio-types";

type SampleChat = ChatDetail & { userId: string };

const SAMPLE_USER_ID = "sample-user";

function photo(name: string, alt: string, width: number, height: number): ImageRef {
  return { src: `/studio-samples/${name}.png`, alt: `Placeholder: ${alt}`, width, height };
}

const thumbs = {
  perfume: photo("chat-perfume", "perfume bottle", 62, 62),
  sneaker: photo("chat-sneaker", "white sneaker", 62, 62),
  headphones: photo("chat-headphones", "silver headphones", 62, 62),
  skincare: photo("chat-skincare", "skincare jar", 62, 62),
  coffee: photo("chat-coffee", "coffee mug", 62, 62),
};

const chats: SampleChat[] = [
  {
    userId: SAMPLE_USER_ID,
    id: "perfume-campaign",
    title: "Perfume Campaign",
    thumbnail: thumbs.perfume,
    updatedAt: "2026-12-14T10:25:00Z",
    selectedVariationId: "perfume-v1",
    messages: [
      {
        id: "perfume-m1",
        role: "user",
        text: "Create a luxury perfume campaign for our new fragrance.",
        createdAt: "2026-12-14T10:24:00Z",
        variations: [],
      },
      {
        id: "perfume-m2",
        role: "assistant",
        text: "Got it. I'll generate a high-end product ad with a refined, editorial look.\n\nPrefer any specific style or mood?",
        createdAt: "2026-12-14T10:24:00Z",
        variations: [],
      },
      {
        id: "perfume-m3",
        role: "user",
        text: "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
        createdAt: "2026-12-14T10:25:00Z",
        variations: [],
      },
      {
        id: "perfume-m4",
        role: "assistant",
        text: "Perfect. Here are 3 ad concepts for your perfume.",
        createdAt: "2026-12-14T10:25:00Z",
        variations: [
          // Variation 1 has a large crop for the preview; 2 and 3 only small ones.
          { id: "perfume-v1", status: "succeeded", image: photo("preview", "perfume ad with lilies on mint", 426, 576) },
          { id: "perfume-v2", status: "succeeded", image: photo("var-2", "perfume ad with petals on peach", 131, 144) },
          { id: "perfume-v3", status: "succeeded", image: photo("var-3", "perfume ad with lilies and silk", 131, 144) },
        ],
      },
    ],
  },
  {
    userId: SAMPLE_USER_ID,
    id: "sneaker-launch",
    title: "Sneaker Launch",
    thumbnail: thumbs.sneaker,
    updatedAt: "2026-12-09T16:02:00Z",
    selectedVariationId: null,
    messages: [
      {
        id: "sneaker-m1",
        role: "user",
        text: "Launch ad for our new running sneaker. Bright, energetic, city streets at dawn.",
        createdAt: "2026-12-09T16:01:00Z",
        variations: [],
      },
      {
        id: "sneaker-m2",
        role: "assistant",
        text: "On it. Here are 2 concepts.",
        createdAt: "2026-12-09T16:02:00Z",
        variations: [
          { id: "sneaker-v1", status: "running" },
          { id: "sneaker-v2", status: "running" },
        ],
      },
    ],
  },
  {
    userId: SAMPLE_USER_ID,
    id: "headphone-ad",
    title: "Headphone Ad",
    thumbnail: thumbs.headphones,
    updatedAt: "2026-12-08T09:40:00Z",
    selectedVariationId: null,
    messages: [
      {
        id: "headphone-m1",
        role: "user",
        text: "Minimal studio ad for silver headphones. Soft shadows, one accent color.",
        createdAt: "2026-12-08T09:39:00Z",
        variations: [],
      },
      {
        id: "headphone-m2",
        role: "assistant",
        text: "Queued 3 concepts. They start in a moment.",
        createdAt: "2026-12-08T09:40:00Z",
        variations: [
          { id: "headphone-v1", status: "queued" },
          { id: "headphone-v2", status: "queued" },
          { id: "headphone-v3", status: "queued" },
        ],
      },
    ],
  },
  {
    userId: SAMPLE_USER_ID,
    id: "skincare-product",
    title: "Skincare Product",
    thumbnail: thumbs.skincare,
    updatedAt: "2026-12-07T14:15:00Z",
    selectedVariationId: null,
    messages: [
      {
        id: "skincare-m1",
        role: "user",
        text: "Clean, calm ad for our night cream. Marble, morning light.",
        createdAt: "2026-12-07T14:14:00Z",
        variations: [],
      },
      {
        id: "skincare-m2",
        role: "assistant",
        text: "Here are 2 concepts.",
        createdAt: "2026-12-07T14:15:00Z",
        variations: [
          { id: "skincare-v1", status: "failed", reason: "The image service refused the request.", refunded: true },
          { id: "skincare-v2", status: "failed", reason: "The image service refused the request.", refunded: true },
        ],
      },
    ],
  },
  {
    userId: SAMPLE_USER_ID,
    id: "coffee-brand",
    title: "Coffee Brand",
    thumbnail: thumbs.coffee,
    updatedAt: "2026-12-05T08:31:00Z",
    selectedVariationId: null,
    messages: [
      {
        id: "coffee-m1",
        role: "user",
        text: "Cozy morning ad for our ceramic mug. Warm wood, steam, a hint of autumn.",
        createdAt: "2026-12-05T08:30:00Z",
        variations: [],
      },
      {
        id: "coffee-m2",
        role: "assistant",
        text: "Here are 2 concepts.",
        createdAt: "2026-12-05T08:31:00Z",
        variations: [
          { id: "coffee-v1", status: "running" },
          { id: "coffee-v2", status: "failed", reason: "It took too long, so we stopped it.", refunded: true },
        ],
      },
    ],
  },
  {
    // Belongs to someone else: proves the studio answers 404 for it.
    userId: "other-user",
    id: "chat-private",
    title: "Private Chat",
    thumbnail: null,
    updatedAt: "2026-12-10T12:00:00Z",
    selectedVariationId: null,
    messages: [],
  },
];

const usage: Record<string, Usage> = {
  [SAMPLE_USER_ID]: { plan: "pro", used: 37, limit: 200, remaining: 163 },
};

async function simulate() {
  const delay = Number(process.env.SAMPLE_DELAY_MS ?? 0);
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  if (process.env.SAMPLE_FAIL === "1") throw new Error("Sample data failure (SAMPLE_FAIL=1)");
}

function withoutOwner(chat: SampleChat): ChatDetail {
  const { userId, ...rest } = chat;
  void userId;
  return rest;
}

export async function sampleChats(userId: string): Promise<ChatDetail[]> {
  await simulate();
  return chats.filter((chat) => chat.userId === userId).map(withoutOwner);
}

export async function sampleUsage(userId: string): Promise<Usage> {
  await simulate();
  return usage[userId] ?? { plan: "free", used: 0, limit: 10, remaining: 10 };
}
