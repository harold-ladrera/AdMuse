/**
 * Development data: gives the five sample chats to one account.
 *
 *   npx tsx prisma/seed.ts     (reads SEED_USER_ID from .env)
 *
 * It only adds, in one transaction, and only to an account with no data yet,
 * so running it again changes nothing. The photos are local placeholders in
 * public/studio-samples/ and don't exist in Cloudinary.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { db } from "./db";

type SampleJob = {
  status: "queued" | "running" | "succeeded" | "failed";
  /** The finished ad, when it succeeded. */
  ad?: keyof typeof photos;
  failureCode?: "provider_refused" | "timed_out";
};

type SampleMessage = {
  role: "user" | "assistant";
  text: string;
  at: string;
  jobs?: SampleJob[];
};

type SampleChat = {
  key: string;
  title: string;
  photo: keyof typeof photos;
  messages: SampleMessage[];
};

/** Pixel sizes of the files in public/studio-samples/. */
const photos = {
  "product-perfume": [1254, 1254],
  "product-sneaker": [1448, 1086],
  "product-headphones": [1448, 1086],
  "product-skincare": [640, 640],
  "product-coffee": [1448, 1086],
  "ad-perfume": [1122, 1402],
  "ad-sneaker": [1122, 1402],
  "ad-headphones": [1122, 1402],
  "ad-skincare": [1122, 1402],
  "ad-coffee": [1122, 1402],
  "var-2": [131, 144],
  "var-3": [131, 144],
} as const;

const PERIOD_START = "2026-12-01";

/** A finished first ad, then a second round left in a given state. */
function twoRounds(opts: {
  key: "sneaker" | "headphones" | "skincare" | "coffee";
  title: string;
  day: string;
  prompt: string;
  followUp: string;
  reply: string;
  jobs: SampleJob[];
}): SampleChat {
  const at = (time: string) => `2026-12-${opts.day}T${time}:00Z`;
  return {
    key: opts.key,
    title: opts.title,
    photo: `product-${opts.key}`,
    messages: [
      { role: "user", text: opts.prompt, at: at("10:00") },
      { role: "assistant", text: "Here's a first concept.", at: at("10:01"), jobs: [{ status: "succeeded", ad: `ad-${opts.key}` }] },
      { role: "user", text: opts.followUp, at: at("10:05") },
      { role: "assistant", text: opts.reply, at: at("10:06"), jobs: opts.jobs },
    ],
  };
}

const chats: SampleChat[] = [
  {
    key: "perfume",
    title: "Perfume Campaign",
    photo: "product-perfume",
    messages: [
      { role: "user", text: "Create a luxury perfume campaign for our new fragrance.", at: "2026-12-14T10:24:00Z" },
      { role: "assistant", text: "Got it. Describe the look you want, and I'll make your ads.", at: "2026-12-14T10:24:00Z" },
      {
        role: "user",
        text: "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
        at: "2026-12-14T10:25:00Z",
      },
      {
        role: "assistant",
        text: "Perfect. Here are 3 ad concepts for your perfume.",
        at: "2026-12-14T10:25:00Z",
        // var-2 and var-3 are small crops from the design, so they look soft when previewed large.
        jobs: [
          { status: "succeeded", ad: "ad-perfume" },
          { status: "succeeded", ad: "var-2" },
          { status: "succeeded", ad: "var-3" },
        ],
      },
    ],
  },
  twoRounds({
    key: "sneaker",
    title: "Sneaker Launch",
    day: "09",
    prompt: "Launch ad for our new running sneaker. Fresh, light, mint tones.",
    followUp: "Love it. Try two more on city streets at dawn.",
    reply: "On it. Here are 2 concepts.",
    jobs: [{ status: "running" }, { status: "running" }],
  }),
  twoRounds({
    key: "headphones",
    title: "Headphone Ad",
    day: "08",
    prompt: "Minimal studio ad for our headphones. Soft light, one accent color.",
    followUp: "Now try 3 with darker, moodier light.",
    reply: "Queued 3 concepts. They start in a moment.",
    jobs: [{ status: "queued" }, { status: "queued" }, { status: "queued" }],
  }),
  twoRounds({
    key: "skincare",
    title: "Skincare Product",
    day: "07",
    prompt: "Clean, calm ad for our night cream. Flowers, water, soft mint.",
    followUp: "Try 2 more on marble in morning light.",
    reply: "Here are 2 concepts.",
    jobs: [
      { status: "failed", failureCode: "provider_refused" },
      { status: "failed", failureCode: "provider_refused" },
    ],
  }),
  twoRounds({
    key: "coffee",
    title: "Coffee Brand",
    day: "05",
    prompt: "Cozy ad for our takeaway cup. Fresh, light, a few coffee beans.",
    followUp: "Two more, warmer and cozier.",
    reply: "Here are 2 concepts.",
    jobs: [{ status: "running" }, { status: "failed", failureCode: "timed_out" }],
  }),
];

/** The same UUID every time for the same account and name. */
function sampleId(userId: string, name: string): string {
  const hex = createHash("sha256").update(`${userId}/${name}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The columns that describe a photo. lib/data/studio.ts turns the public id into the local file. */
function photoColumns(assetId: string, name: keyof typeof photos) {
  const [width, height] = photos[name];
  return {
    publicId: `samples/${assetId}/${name}`,
    cloudinaryAssetId: `sample-${assetId}`,
    width,
    height,
    format: "png",
    bytes: statSync(`public/studio-samples/${name}.png`).size,
  };
}

async function seed(userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { User, UsagePeriod, Chat, Message, Asset, Generation, CreditEntry } = tx.orm.public;
    if (await User.first({ id: userId })) return false;

    const jobs = chats.flatMap((chat) => chat.messages.flatMap((message) => message.jobs ?? []));
    const used = jobs.filter((job) => job.status !== "failed").length;
    await User.create({ id: userId });
    await UsagePeriod.create({ userId, periodStart: PERIOD_START, used });

    for (const chat of chats) {
      const chatId = sampleId(userId, chat.key);
      const photoId = sampleId(userId, `${chat.key}/photo`);
      const createdAt = new Date(chat.messages[0].at);
      await Chat.create({ id: chatId, userId, title: chat.title, createdAt, updatedAt: new Date(chat.messages.at(-1)!.at) });
      await Asset.create({ id: photoId, userId, chatId, kind: "upload", createdAt, ...photoColumns(photoId, chat.photo) });

      let selectedAssetId: string | null = null;
      let prompt = "";
      for (const [index, message] of chat.messages.entries()) {
        const messageId = sampleId(userId, `${chat.key}/message-${index}`);
        const sentAt = new Date(message.at);
        if (message.role === "user") prompt = message.text;
        await Message.create({
          id: messageId,
          chatId,
          position: index + 1,
          role: message.role,
          text: message.text,
          photoAssetId: index === 0 ? photoId : null,
          createdAt: sentAt,
        });

        for (const [jobIndex, job] of (message.jobs ?? []).entries()) {
          const name = `${chat.key}/message-${index}/job-${jobIndex}`;
          const generationId = sampleId(userId, name);
          const ended = job.status === "succeeded" || job.status === "failed";
          // One millisecond apart, so the ads keep their order.
          const jobCreatedAt = new Date(sentAt.getTime() + jobIndex);
          await Generation.create({
            id: generationId,
            userId,
            chatId,
            messageId,
            sourceAssetId: photoId,
            action: "generate",
            prompt,
            status: job.status,
            failureCode: job.failureCode ?? null,
            idempotencyKey: `sample/${name}`,
            cost: 1,
            periodStart: PERIOD_START,
            createdAt: jobCreatedAt,
            startedAt: job.status === "queued" ? null : jobCreatedAt,
            finishedAt: ended ? new Date(sentAt.getTime() + 30_000) : null,
          });

          const entry = { userId, periodStart: PERIOD_START, generationId };
          await CreditEntry.create({ ...entry, amount: 1, reason: "charge", createdAt: jobCreatedAt });
          if (job.status === "failed") {
            await CreditEntry.create({ ...entry, amount: -1, reason: "refund", createdAt: new Date(sentAt.getTime() + 30_000) });
          }

          if (job.ad) {
            const adId = sampleId(userId, `${name}/ad`);
            await Asset.create({ id: adId, userId, chatId, kind: "generated", generationId, createdAt: jobCreatedAt, ...photoColumns(adId, job.ad) });
            selectedAssetId ??= adId;
          }
        }
      }
      await Chat.where({ id: chatId, userId }).update({ selectedAssetId });
    }
    return true;
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("The seed is for development only.");
  const userId = process.env.SEED_USER_ID;
  if (!userId?.startsWith("user_")) throw new Error("Set SEED_USER_ID in .env to a Clerk user id (user_…).");
  const added = await seed(userId);
  console.log(added ? `Added ${chats.length} sample chats.` : "This account already has data, so nothing was added.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
