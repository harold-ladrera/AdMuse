/**
 * npm run check:jobs
 *
 * Proves, on the real database, that sends, retries and workers never make a
 * job twice, that stuck jobs end, and that users can't reach each other's
 * jobs. It makes no images: the one start it sends has a made up source, which
 * Cloudinary refuses. It uses two made up users and removes only their rows.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import {
  chooseAd,
  claimJob,
  completeJob,
  ensureUser,
  failJob,
  queueAds,
  queueEdit,
  retryFailedJob,
  sendPromptToChat,
} from "../lib/data/generations";
import type { EditAction } from "../lib/actions/edits";
import { getChat, getMessageVariations } from "../lib/data/studio";
import { recoverJobs } from "../lib/jobs/recover";
import { runJobs } from "../lib/jobs/run";
import { db } from "../prisma/db";

const run = randomUUID().slice(0, 8);
const userA = `user_check_${run}_a`;
const userB = `user_check_${run}_b`;
const { User, Chat, Message, Asset, Generation, UsagePeriod, CreditEntry } = db.orm.public;

let failures = 0;
function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
}

/** A chat with its first two jobs queued, as startChat saves it. The photo doesn't exist in Cloudinary. */
async function makeChat(userId: string) {
  const chatId = randomUUID();
  const jobIds = await db.transaction(async (tx) => {
    await ensureUser(tx, userId);
    await tx.orm.public.Chat.create({ id: chatId, userId, title: "check:jobs" });
    const photo = await tx.orm.public.Asset.create({
      userId,
      chatId,
      kind: "upload",
      publicId: `users/${userId}/uploads/${chatId}`,
      cloudinaryAssetId: chatId.replaceAll("-", ""),
      width: 100,
      height: 100,
      format: "png",
      bytes: 100,
    });
    return queueAds(tx, userId, { chatId, position: 1, prompt: "check", sourceAssetId: photo.id, withPhoto: true, requestKey: randomUUID() });
  });
  return { chatId, jobIds };
}

const jobsOf = (chatId: string) =>
  Generation.where({ chatId }).select("id", "status", "failureCode", "messageId", "retryOfId").all();
const statusOf = async (id: string) => (await Generation.first({ id }))?.status;
const failAll = (ids: string[]) => Promise.all(ids.map((id) => failJob(userA, id, "queued", "timed_out")));

const fakeImage = (id: string) => ({
  publicId: `generations/${id}`,
  cloudinaryAssetId: randomUUID(),
  width: 1024,
  height: 1280,
  format: "png",
  bytes: 1,
});

/** Ends a queued job with a made up image, as a worker would. */
async function finish(id: string) {
  await claimJob(userA, id);
  await completeJob(userA, id, fakeImage(id));
}

async function checkEdits() {
  console.log("Editing");
  const { chatId, jobIds } = await makeChat(userA);
  for (const id of jobIds) await finish(id);
  const [first, second] = jobIds;
  const photoId = (await Asset.where({ chatId, kind: "upload" }).select("id").first())!.id;
  const adOf = async (generationId: string) => (await Asset.first({ generationId }))!;
  const chosen = async () => (await Chat.first({ id: chatId }))!.selectedAssetId;
  const edit = (adId: string, action: EditAction = "edit", requestId: string = randomUUID(), userId = userA) =>
    queueEdit(userId, { chatId, requestId, adId, action, prompt: "warmer light" });
  const jobId = (result: Awaited<ReturnType<typeof queueEdit>>) => (result.ok ? result.jobIds[0] : "");
  await Asset.where({ generationId: first }).updateAll({ headline: "Glow", headlinePosition: "top" });
  const before = JSON.stringify(await adOf(first));

  const requestId = randomUUID();
  const twice = await Promise.all([edit(first, "remove", requestId), edit(first, "remove", requestId)]);
  const pairs = (await Message.where({ chatId }).select("id").all()).length;
  const jobs = (await jobsOf(chatId)).length;
  report(twice.every((r) => r.ok) && pairs === 4 && jobs === 3, "The same edit twice at once makes one message pair and 1 job", `${pairs - 2} messages, ${jobs - 2} job`);
  const childA = twice.map(jobId).find(Boolean)!;
  const text = await Message.where({ chatId, position: 3 }).select("text").first();
  report(text?.text === "Remove: warmer light", "The message says what was asked", text?.text ?? "none");
  await finish(childA);
  report((await chosen()) === (await adOf(childA)).id, "The new version becomes the chosen ad", "yes");

  const back = await chooseAd(userA, chatId, first);
  report(back && (await chosen()) === (await adOf(first)).id, "Going back to version 1 is saved", back);
  const childB = jobId(await edit(first, "background"));
  await chooseAd(userA, chatId, second);
  await finish(childB);
  report((await chosen()) === (await adOf(second)).id, "An edit doesn't take over from another pick", "kept");

  const root = await adOf(first);
  const children = [await adOf(childA), await adOf(childB)];
  report(children.every((ad) => ad.parentId === root.id), "Two edits of version 1 are two branches of it", children.map((ad) => ad.parentId === root.id));
  report(JSON.stringify(root) === before, "Version 1 hasn't changed", "same row");
  report(children.every((ad) => ad.headline === "Glow" && ad.headlinePosition === "top"), "A new version starts with the headline", children.map((ad) => ad.headline));
  const grandchild = jobId(await edit(childA));
  await finish(grandchild);
  const tiles = (await getChat(userA, chatId))!.messages.flatMap((m) => m.variations);
  const lineage = tiles.map((v) => (v.status === "succeeded" ? `${v.version}<${v.from?.version ?? "photo"}` : v.status));
  report(lineage.join() === "1<photo,2<photo,3<1,4<1,5<3", "The chat reads back every version and its parent", lineage);

  const race = await Promise.all([edit(first), sendPromptToChat(userA, { chatId, requestId: randomUUID(), prompt: "new" })]);
  report(race.filter((r) => r.ok).length === 1, "An edit and a new prompt at once: one wins", race.map((r) => r.ok));
  await failAll((await jobsOf(chatId)).filter((job) => job.status === "queued").map((job) => job.id));

  const failing = jobId(await edit(second, "remove"));
  await runJobs(userA, [failing]);
  const refused = await Generation.first({ id: failing });
  report(refused?.status === "failed", "An effect on a missing file fails the job", refused?.failureCode ?? refused?.status ?? "none");
  const retried = (await retryFailedJob(userA, failing))!.jobIds[0];
  const attempt = await Generation.first({ id: retried });
  report(attempt?.action === "remove" && attempt.sourceAssetId === refused?.sourceAssetId, "Its retry keeps the action and the source", attempt?.action ?? "none");
  await failAll([retried]);

  const other = await makeChat(userA);
  await finish(other.jobIds[0]);
  const bad = {
    "another user's ad": [await edit(first, "edit", randomUUID(), userB), await chooseAd(userB, chatId, first)],
    "an ad of another chat": [await edit(other.jobIds[0]), await chooseAd(userA, chatId, other.jobIds[0])],
    "a product photo": [await edit(photoId), await chooseAd(userA, chatId, photoId)],
    "a failed ad": [await edit(failing), await chooseAd(userA, chatId, failing)],
    "a made up ad": [await edit(randomUUID()), await chooseAd(userA, chatId, randomUUID())],
  };
  for (const [what, answer] of Object.entries(bad)) {
    report(JSON.stringify(answer) === '[{"ok":false,"reason":"missing"},false]', `Can't edit or choose ${what}`, answer);
  }
}

async function check() {
  console.log("Sending");
  const a = await makeChat(userA);
  const busy = await sendPromptToChat(userA, { chatId: a.chatId, requestId: randomUUID(), prompt: "next" });
  report(!busy.ok && busy.reason === "busy", "A chat with waiting ads refuses a new send", busy);
  await failAll(a.jobIds);

  const same = { chatId: a.chatId, requestId: randomUUID(), prompt: "same" };
  const twice = await Promise.all([sendPromptToChat(userA, same), sendPromptToChat(userA, same)]);
  const messages = await Message.where({ chatId: a.chatId }).select("id").all();
  const jobs = await jobsOf(a.chatId);
  report(twice.every((r) => r.ok), "The same send twice at once is accepted twice", twice.map((r) => r.ok));
  report(messages.length === 4 && jobs.length === 4, "and makes one message pair and 2 jobs", `${messages.length - 2} messages, ${jobs.length - 2} jobs`);
  const queued = jobs.filter((job) => job.status === "queued").map((job) => job.id);
  await failAll(queued);

  const race = await Promise.all(
    ["one", "two"].map((prompt) => sendPromptToChat(userA, { chatId: a.chatId, requestId: randomUUID(), prompt })),
  );
  report(race.filter((r) => r.ok).length === 1, "Two different sends at once: one wins, one waits", race.map((r) => (r.ok ? "ok" : r.reason)));
  const raced = (await jobsOf(a.chatId)).filter((job) => job.status === "queued").map((job) => job.id);

  console.log("Status");
  const claims = await Promise.all([claimJob(userA, raced[0]), claimJob(userA, raced[0])]);
  report(claims.filter(Boolean).length === 1, "A job claimed twice at once is claimed once", claims.map(Boolean));
  const image = { publicId: `generations/${raced[0]}`, cloudinaryAssetId: randomUUID(), width: 1024, height: 1280, format: "png", bytes: 1 };
  const completions = await Promise.allSettled([completeJob(userA, raced[0], image), completeJob(userA, raced[0], image)]);
  const assets = await Asset.where({ generationId: raced[0] }).select("id").all();
  report(assets.length === 1 && (await statusOf(raced[0])) === "succeeded", "Completed twice at once, it has one image", completions.map((c) => (c.status === "fulfilled" ? c.value : "error")));
  const chat = await Chat.first({ id: a.chatId });
  report(chat?.selectedAssetId === assets[0]?.id, "The first finished ad becomes the chosen one", chat?.selectedAssetId ?? "none");
  const late = [await failJob(userA, raced[0], "running", "timed_out"), await claimJob(userA, raced[0])];
  report(!late[0] && !late[1] && (await statusOf(raced[0])) === "succeeded", "A finished job can't change", late);

  console.log("Failing and trying again");
  await runJobs(userA, [raced[1]]);
  const refused = await Generation.first({ id: raced[1] });
  report(refused?.failureCode === "provider_unavailable" && refused.providerTaskId === null, "A start Cloudinary refuses fails the job", refused?.failureCode ?? "none");
  const retries = await Promise.all([retryFailedJob(userA, raced[1]), retryFailedJob(userA, raced[1])]);
  const attempts = await Generation.where({ retryOfId: raced[1] }).select("id", "idempotencyKey").all();
  report(attempts.length === 1 && retries.every(Boolean), "Retried twice at once, it gets one new job", retries);
  report(attempts[0]?.idempotencyKey.endsWith(":2"), "The retry keeps its variation number", attempts[0]?.idempotencyKey ?? "none");
  report((await retryFailedJob(userA, raced[0])) === null, "A finished ad can't be retried", "null");
  const tiles = await getMessageVariations(userA, refused!.messageId);
  report(
    tiles?.variations.map((v) => v.id).join() === [raced[0], attempts[0].id].join(),
    "The retry takes the failed tile's place",
    tiles?.variations.map((v) => v.status) ?? "none",
  );

  console.log("Recovering");
  const b = await makeChat(userA);
  await claimJob(userA, b.jobIds[0]);
  const live = await getMessageVariations(userA, (await jobsOf(b.chatId))[0].messageId);
  await recoverJobs(userA, live!.liveJobs);
  const ended = await jobsOf(b.chatId);
  report(live!.liveJobs.length === 2 && ended.every((job) => job.failureCode === "timed_out"), "A stuck waiting job and a stuck running job both end", ended.map((job) => job.status));

  console.log("Ownership");
  const stolen = [
    await sendPromptToChat(userB, { chatId: b.chatId, requestId: randomUUID(), prompt: "x" }),
    await sendPromptToChat(userB, { chatId: randomUUID(), requestId: randomUUID(), prompt: "x" }),
  ];
  report(JSON.stringify(stolen[0]) === JSON.stringify(stolen[1]) && !stolen[0].ok, "Another user's chat looks like a missing one", stolen[0]);
  report((await getMessageVariations(userB, ended[0].messageId)) === null, "Another user can't read the tiles", "null");
  report((await retryFailedJob(userB, b.jobIds[0])) === null, "Another user can't try again", "null");
  report((await claimJob(userB, attempts[0].id)) === null, "Another user can't claim a job", "null");
  await Chat.where({ id: b.chatId }).updateAll({ deletedAt: new Date() });
  const gone = [
    await getMessageVariations(userA, ended[0].messageId),
    await retryFailedJob(userA, b.jobIds[0]),
    await sendPromptToChat(userA, { chatId: b.chatId, requestId: randomUUID(), prompt: "x" }),
  ];
  report(gone[0] === null && gone[1] === null && JSON.stringify(gone[2]) === JSON.stringify(stolen[0]), "A deleted chat looks like a missing one", gone);

  await checkEdits();

  const used = await UsagePeriod.where({ userId: userA }).select("used").all();
  const entries = await CreditEntry.where({ userId: userA }).select("id").all();
  report(used.every((period) => period.used === 0) && entries.length === 0, "No credits moved", used);
}

async function cleanUp() {
  for (const userId of [userA, userB]) {
    await Chat.where({ userId }).deleteAll();
    await UsagePeriod.where({ userId }).deleteAll();
    await User.where({ id: userId }).deleteAll();
  }
}

async function main() {
  try {
    await check();
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\ncheck:jobs passed." : `\ncheck:jobs failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
