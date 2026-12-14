/**
 * Sample data for the studio until the database exists (plan 02).
 * Only lib/data/studio.ts may import this file. The photos in
 * public/studio-samples/ are placeholders: the product shots and ads were
 * supplied as samples, and var-2 and var-3 are cropped from the design.
 *
 * Dev switches, read from .env:
 *   SAMPLE_DELAY_MS=3000  slows every read, to see the loading states
 *   SAMPLE_FAIL=1         makes every read throw, to see the error state
 */
import type { ChatDetail, ImageRef, Message, Usage, Variation } from "../studio-types";

type SampleChat = ChatDetail & { userId: string };

const SAMPLE_USER_ID = "sample-user";

function photo(name: string, alt: string, width: number, height: number): ImageRef {
  return { src: `/studio-samples/${name}.png`, alt: `Placeholder: ${alt}`, width, height };
}

/** Product photos, shown in the chat list. */
const products = {
  perfume: photo("product-perfume", "pink perfume bottle", 1254, 1254),
  sneaker: photo("product-sneaker", "white and black sneaker", 1448, 1086),
  headphones: photo("product-headphones", "black headphones", 1448, 1086),
  skincare: photo("product-skincare", "skincare cream jar", 640, 640),
  coffee: photo("product-coffee", "coffee mug", 1448, 1086),
};

/** Finished ads (4:5), one per product. */
const ads = {
  perfume: photo("ad-perfume", "perfume ad with lilies on mint", 1122, 1402),
  sneaker: photo("ad-sneaker", "sneaker ad with lilies on mint", 1122, 1402),
  headphones: photo("ad-headphones", "headphones ad with lilies on mint", 1122, 1402),
  skincare: photo("ad-skincare", "skincare ad with lilies on mint", 1122, 1402),
  coffee: photo("ad-coffee", "coffee cup ad with lilies on mint", 1122, 1402),
};

function message(id: string, role: Message["role"], text: string, createdAt: string, variations: Variation[] = []): Message {
  return { id, role, text, createdAt, variations };
}

/**
 * A chat with a finished first round, then a refinement still in a given
 * state, so each state shows in the conversation while the preview has an ad.
 */
function twoRounds(opts: {
  key: keyof typeof ads;
  id: string;
  title: string;
  day: string;
  prompt: string;
  followUp: string;
  reply: string;
  refinement: Variation[];
}): SampleChat {
  const at = (time: string) => `2026-12-${opts.day}T${time}:00Z`;
  return {
    userId: SAMPLE_USER_ID,
    id: opts.id,
    title: opts.title,
    thumbnail: products[opts.key],
    updatedAt: at("10:06"),
    selectedVariationId: `${opts.key}-v1`,
    messages: [
      message(`${opts.key}-m1`, "user", opts.prompt, at("10:00")),
      message(`${opts.key}-m2`, "assistant", "Here's a first concept.", at("10:01"), [
        { id: `${opts.key}-v1`, status: "succeeded", image: ads[opts.key] },
      ]),
      message(`${opts.key}-m3`, "user", opts.followUp, at("10:05")),
      message(`${opts.key}-m4`, "assistant", opts.reply, at("10:06"), opts.refinement),
    ],
  };
}

const chats: SampleChat[] = [
  {
    userId: SAMPLE_USER_ID,
    id: "perfume-campaign",
    title: "Perfume Campaign",
    thumbnail: products.perfume,
    updatedAt: "2026-12-14T10:25:00Z",
    selectedVariationId: "perfume-v1",
    messages: [
      message("perfume-m1", "user", "Create a luxury perfume campaign for our new fragrance.", "2026-12-14T10:24:00Z"),
      message(
        "perfume-m2",
        "assistant",
        "Got it. I'll generate a high-end product ad with a refined, editorial look.\n\nPrefer any specific style or mood?",
        "2026-12-14T10:24:00Z",
      ),
      message(
        "perfume-m3",
        "user",
        "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
        "2026-12-14T10:25:00Z",
      ),
      message("perfume-m4", "assistant", "Perfect. Here are 3 ad concepts for your perfume.", "2026-12-14T10:25:00Z", [
        { id: "perfume-v1", status: "succeeded", image: ads.perfume },
        // 2 and 3 are small crops from the design, so they look soft when previewed large.
        { id: "perfume-v2", status: "succeeded", image: photo("var-2", "perfume ad with petals on peach", 131, 144) },
        { id: "perfume-v3", status: "succeeded", image: photo("var-3", "perfume ad with lilies and silk", 131, 144) },
      ]),
    ],
  },
  twoRounds({
    key: "sneaker",
    id: "sneaker-launch",
    title: "Sneaker Launch",
    day: "09",
    prompt: "Launch ad for our new running sneaker. Fresh, light, mint tones.",
    followUp: "Love it. Try two more on city streets at dawn.",
    reply: "On it. Here are 2 concepts.",
    refinement: [
      { id: "sneaker-v2", status: "running" },
      { id: "sneaker-v3", status: "running" },
    ],
  }),
  twoRounds({
    key: "headphones",
    id: "headphone-ad",
    title: "Headphone Ad",
    day: "08",
    prompt: "Minimal studio ad for our headphones. Soft light, one accent color.",
    followUp: "Now try 3 with darker, moodier light.",
    reply: "Queued 3 concepts. They start in a moment.",
    refinement: [
      { id: "headphones-v2", status: "queued" },
      { id: "headphones-v3", status: "queued" },
      { id: "headphones-v4", status: "queued" },
    ],
  }),
  twoRounds({
    key: "skincare",
    id: "skincare-product",
    title: "Skincare Product",
    day: "07",
    prompt: "Clean, calm ad for our night cream. Flowers, water, soft mint.",
    followUp: "Try 2 more on marble in morning light.",
    reply: "Here are 2 concepts.",
    refinement: [
      { id: "skincare-v2", status: "failed", reason: "The image service refused the request.", refunded: true },
      { id: "skincare-v3", status: "failed", reason: "The image service refused the request.", refunded: true },
    ],
  }),
  twoRounds({
    key: "coffee",
    id: "coffee-brand",
    title: "Coffee Brand",
    day: "05",
    prompt: "Cozy ad for our takeaway cup. Fresh, light, a few coffee beans.",
    followUp: "Two more, warmer and cozier.",
    reply: "Here are 2 concepts.",
    refinement: [
      { id: "coffee-v2", status: "running" },
      { id: "coffee-v3", status: "failed", reason: "It took too long, so we stopped it.", refunded: true },
    ],
  }),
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

/** The sample owner's month. Every signed-in user gets it (see ownerOf). */
const sampleUsageRow: Usage = { plan: "pro", used: 37, limit: 200, remaining: 163 };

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

/**
 * Until the database (plan 03): the sample chats belong to whoever is signed
 * in, so every real Clerk user sees a filled studio. The "other-user" chat
 * stays foreign, so opening it still shows the same 404 as a missing chat.
 */
function ownerOf(chat: SampleChat, callerId: string): string {
  return chat.userId === SAMPLE_USER_ID ? callerId : chat.userId;
}

export async function sampleChats(userId: string): Promise<ChatDetail[]> {
  await simulate();
  return chats.filter((chat) => ownerOf(chat, userId) === userId).map(withoutOwner);
}

export async function sampleUsage(userId: string): Promise<Usage> {
  void userId;
  await simulate();
  return sampleUsageRow;
}
