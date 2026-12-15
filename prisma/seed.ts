/**
 * Development data: gives the five sample chats to one account.
 *
 *   npx tsx prisma/seed.ts     (reads SEED_USER_ID from .env)
 *
 * The placeholder photos in public/studio-samples/ go to Cloudinary first, as
 * private files, and then the rows are added in one transaction. An account
 * that already has data gets no new rows: only sample rows from before uploads
 * existed are pointed at their Cloudinary file. Running it again changes nothing.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getCloudinary, withTimeout } from "../lib/cloudinary/client";
import { uploadPublicId, type UploadedPhoto } from "../lib/cloudinary/uploads";
import { db } from "./db";

type SampleJob = {
  status: "queued" | "running" | "succeeded" | "failed";
  /** The finished ad, when it succeeded. */
  ad?: PhotoName;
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
  photo: PhotoName;
  messages: SampleMessage[];
};

/** The files in public/studio-samples/. */
type PhotoName =
  | "product-perfume"
  | "product-sneaker"
  | "product-headphones"
  | "product-skincare"
  | "product-coffee"
  | "ad-perfume"
  | "ad-sneaker"
  | "ad-headphones"
  | "ad-skincare"
  | "ad-coffee"
  | "var-2"
  | "var-3";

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

type SamplePhoto = { assetId: string; name: PhotoName; publicId: string };

/** Every photo and ad in the sample chats, with the place a real one would have in Cloudinary. */
function samplePhotos(userId: string): SamplePhoto[] {
  return chats.flatMap((chat) => {
    const photoId = sampleId(userId, `${chat.key}/photo`);
    const ads = chat.messages.flatMap((message, index) =>
      (message.jobs ?? []).flatMap((job, jobIndex) => {
        const name = `${chat.key}/message-${index}/job-${jobIndex}`;
        if (!job.ad) return [];
        return [{ assetId: sampleId(userId, `${name}/ad`), name: job.ad, publicId: `generations/${sampleId(userId, name)}` }];
      }),
    );
    return [{ assetId: photoId, name: chat.photo, publicId: uploadPublicId(userId, photoId) }, ...ads];
  });
}

const uploadResultSchema = z.object({
  asset_id: z.string(),
  public_id: z.string(),
  width: z.number(),
  height: z.number(),
  format: z.string(),
  bytes: z.number(),
});

/** Uploads one sample as a private file. A file that is already there is kept and returned. */
async function uploadSample({ name, publicId }: SamplePhoto): Promise<UploadedPhoto> {
  const result = await withTimeout(
    getCloudinary().sdk.uploader.upload(`public/studio-samples/${name}.png`, {
      public_id: publicId,
      asset_folder: publicId.slice(0, publicId.lastIndexOf("/")),
      resource_type: "image",
      type: "authenticated",
      overwrite: false,
    }),
    60_000,
  );
  const { asset_id, public_id, width, height, format, bytes } = uploadResultSchema.parse(result);
  return { publicId: public_id, cloudinaryAssetId: asset_id, width, height, format, bytes };
}

/** Points sample rows from before uploads existed at their real file. Returns how many it changed. */
async function moveOldSamples(userId: string): Promise<number> {
  const rows = await db.orm.public.Asset.where({ workspaceId: userId }).select("id", "publicId").all();
  const old = new Set(rows.filter((row) => row.publicId.startsWith("samples/")).map((row) => row.id));
  const samples = samplePhotos(userId).filter((sample) => old.has(sample.assetId));
  for (const sample of samples) {
    const uploaded = await uploadSample(sample);
    await db.orm.public.Asset.where({ id: sample.assetId, workspaceId: userId }).update(uploaded);
  }
  return samples.length;
}

async function seed(userId: string): Promise<boolean> {
  if (await db.orm.public.User.first({ id: userId })) return false;

  // Uploads finish before the transaction opens.
  const uploaded = new Map<string, UploadedPhoto>();
  for (const sample of samplePhotos(userId)) uploaded.set(sample.assetId, await uploadSample(sample));
  const photoColumns = (assetId: string) => {
    const photo = uploaded.get(assetId);
    if (!photo) throw new Error(`Sample photo ${assetId} wasn't uploaded.`);
    return photo;
  };

  return db.transaction(async (tx) => {
    const { User, UsagePeriod, Chat, Message, Asset, Generation, CreditEntry } = tx.orm.public;
    if (await User.first({ id: userId })) return false;

    const jobs = chats.flatMap((chat) => chat.messages.flatMap((message) => message.jobs ?? []));
    const used = jobs.filter((job) => job.status !== "failed").length;
    await User.create({ id: userId });
    await UsagePeriod.create({ workspaceId: userId, periodStart: PERIOD_START, used });

    for (const chat of chats) {
      const chatId = sampleId(userId, chat.key);
      const photoId = sampleId(userId, `${chat.key}/photo`);
      const createdAt = new Date(chat.messages[0].at);
      await Chat.create({ id: chatId, workspaceId: userId, title: chat.title, createdAt, updatedAt: new Date(chat.messages.at(-1)!.at) });
      await Asset.create({ id: photoId, workspaceId: userId, chatId, kind: "upload", createdAt, ...photoColumns(photoId) });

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
          senderId: message.role === "user" ? userId : null,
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
            workspaceId: userId,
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

          const entry = { workspaceId: userId, periodStart: PERIOD_START, generationId };
          await CreditEntry.create({ ...entry, amount: 1, reason: "charge", createdAt: jobCreatedAt });
          if (job.status === "failed") {
            await CreditEntry.create({ ...entry, amount: -1, reason: "refund", createdAt: new Date(sentAt.getTime() + 30_000) });
          }

          if (job.ad) {
            const adId = sampleId(userId, `${name}/ad`);
            await Asset.create({ id: adId, workspaceId: userId, chatId, kind: "generated", generationId, createdAt: jobCreatedAt, ...photoColumns(adId) });
            selectedAssetId ??= adId;
          }
        }
      }
      await Chat.where({ id: chatId, workspaceId: userId }).update({ selectedAssetId });
    }
    return true;
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("The seed is for development only.");
  const userId = process.env.SEED_USER_ID;
  if (!userId?.startsWith("user_")) throw new Error("Set SEED_USER_ID in .env to a Clerk user id (user_…).");
  if (await seed(userId)) {
    console.log(`Added ${chats.length} sample chats.`);
    return;
  }
  const moved = await moveOldSamples(userId);
  console.log(`This account already has data, so no chats were added. Sample photos moved to Cloudinary: ${moved}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
