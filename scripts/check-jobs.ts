/**
 * npm run check:jobs
 *
 * Proves, on the real database, that sends, retries and workers never make a
 * job twice, that stuck jobs end, and that users can't reach each other's
 * jobs, and that a team's chats are shared by its members and found nowhere
 * else. It makes no images: the starts it sends have a made up source, which
 * Cloudinary refuses. It uses two made up users and one team, and removes only
 * their rows.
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
  queueFill,
  retryFailedJob,
  sendPromptToChat,
  setHeadline,
  type SendResult,
} from "../lib/data/generations";
import type { EditAction } from "../lib/actions/edits";
import { getChat, getMessageVariations, listChats } from "../lib/data/studio";
import { recoverJobs } from "../lib/jobs/recover";
import { runJobs } from "../lib/jobs/run";
import type { Member } from "../lib/entitlements";
import { db } from "../prisma/db";
import { paidMember, readLedger, removeRows } from "./shared/workspaces";

const run = randomUUID().slice(0, 8);
const userA = `user_check_${run}_a`;
const userB = `user_check_${run}_b`;
const team = `org_check_${run}`;
// Everyone is on a paid plan, so limits never get in the way here. check:credits tests them.
const all = paidMember(userA, null).entitlements;
const personalA = paidMember(userA, null);
const personalB = paidMember(userB, null);
const teamA = paidMember(userA, team);
const teamB = paidMember(userB, team);
const { Chat, Message, Asset, Generation } = db.orm.public;

const firstJob = (result: SendResult) => (result.ok ? result.jobIds[0] : "");

let failures = 0;
function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
}

/** A chat with its first two jobs queued, as startChat saves it. The photo doesn't exist in Cloudinary. */
async function makeChat(caller: Member) {
  const { userId, workspaceId } = caller;
  const chatId = randomUUID();
  const jobIds = await db.transaction(async (tx) => {
    await ensureUser(tx, userId);
    await tx.orm.public.Chat.create({ id: chatId, workspaceId, title: "check:jobs" });
    const photo = await tx.orm.public.Asset.create({
      workspaceId,
      chatId,
      kind: "upload",
      publicId: `users/${userId}/uploads/${chatId}`,
      cloudinaryAssetId: chatId.replaceAll("-", ""),
      width: 100,
      height: 100,
      format: "png",
      bytes: 100,
    });
    return queueAds(tx, caller, { chatId, position: 1, prompt: "check", count: 2, sourceAssetId: photo.id, withPhoto: true, requestKey: randomUUID() });
  });
  return { chatId, jobIds };
}

const jobsOf = (chatId: string) =>
  Generation.where({ chatId }).select("id", "status", "failureCode", "messageId", "retryOfId").all();
const statusOf = async (id: string) => (await Generation.first({ id }))?.status;
const failAll = (ids: string[]) => Promise.all(ids.map((id) => failJob(personalA.workspaceId, id, "queued", "timed_out")));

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
  await claimJob(personalA.workspaceId, id);
  await completeJob(personalA.workspaceId, id, fakeImage(id));
}

async function checkEdits() {
  console.log("Editing");
  const { chatId, jobIds } = await makeChat(personalA);
  for (const id of jobIds) await finish(id);
  const [first, second] = jobIds;
  const photoId = (await Asset.where({ chatId, kind: "upload" }).select("id").first())!.id;
  const adOf = async (generationId: string) => (await Asset.first({ generationId }))!;
  const chosen = async () => (await Chat.first({ id: chatId }))!.selectedAssetId;
  const edit = (adId: string, action: EditAction = "edit", requestId: string = randomUUID(), caller = personalA) =>
    queueEdit(caller, { chatId, requestId, adId, action, prompt: "warmer light" });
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

  const back = await chooseAd(personalA.workspaceId, chatId, first);
  report(back && (await chosen()) === (await adOf(first)).id, "Going back to version 1 is saved", back);
  const childB = jobId(await edit(first, "background"));
  await chooseAd(personalA.workspaceId, chatId, second);
  await finish(childB);
  report((await chosen()) === (await adOf(second)).id, "An edit doesn't take over from another pick", "kept");

  const root = await adOf(first);
  const children = [await adOf(childA), await adOf(childB)];
  report(children.every((ad) => ad.parentId === root.id), "Two edits of version 1 are two branches of it", children.map((ad) => ad.parentId === root.id));
  report(JSON.stringify(root) === before, "Version 1 hasn't changed", "same row");
  report(children.every((ad) => ad.headline === "Glow" && ad.headlinePosition === "top"), "A new version starts with the headline", children.map((ad) => ad.headline));
  const grandchild = jobId(await edit(childA));
  await finish(grandchild);
  const tiles = (await getChat(personalA.workspaceId, chatId, all))!.messages.flatMap((m) => m.variations);
  const lineage = tiles.map((v) => (v.status === "succeeded" ? `${v.version}<${v.from?.version ?? "photo"}` : v.status));
  report(lineage.join() === "1<photo,2<photo,3<1,4<1,5<3", "The chat reads back every version and its parent", lineage);

  const race = await Promise.all([edit(first), sendPromptToChat(personalA, { chatId, requestId: randomUUID(), prompt: "new", count: 2 })]);
  report(race.filter((r) => r.ok).length === 1, "An edit and a new prompt at once: one wins", race.map((r) => r.ok));
  await failAll((await jobsOf(chatId)).filter((job) => job.status === "queued").map((job) => job.id));

  const failing = jobId(await edit(second, "remove"));
  await runJobs(personalA.workspaceId, [failing]);
  const refused = await Generation.first({ id: failing });
  report(refused?.status === "failed", "An effect on a missing file fails the job", refused?.failureCode ?? refused?.status ?? "none");
  const retried = firstJob(await retryFailedJob(personalA, failing));
  const attempt = await Generation.first({ id: retried });
  report(attempt?.action === "remove" && attempt.sourceAssetId === refused?.sourceAssetId, "Its retry keeps the action and the source", attempt?.action ?? "none");
  await failAll([retried]);

  const other = await makeChat(personalA);
  await finish(other.jobIds[0]);
  const bad = {
    "another user's ad": [await edit(first, "edit", randomUUID(), personalB), await chooseAd(personalB.workspaceId, chatId, first)],
    "an ad of another chat": [await edit(other.jobIds[0]), await chooseAd(personalA.workspaceId, chatId, other.jobIds[0])],
    "a product photo": [await edit(photoId), await chooseAd(personalA.workspaceId, chatId, photoId)],
    "a failed ad": [await edit(failing), await chooseAd(personalA.workspaceId, chatId, failing)],
    "a made up ad": [await edit(randomUUID()), await chooseAd(personalA.workspaceId, chatId, randomUUID())],
  };
  for (const [what, answer] of Object.entries(bad)) {
    report(JSON.stringify(answer) === '[{"ok":false,"reason":"missing"},false]', `Can't edit or choose ${what}`, answer);
  }
}

async function checkSizes() {
  console.log("Headline and 16 by 9");
  const { chatId, jobIds } = await makeChat(teamA);
  const { workspaceId } = teamA;
  const finishIn = async (id: string) => {
    await claimJob(workspaceId, id);
    await completeJob(workspaceId, id, fakeImage(id));
  };
  for (const id of jobIds) await finishIn(id);
  const [ad, other] = jobIds;
  const photoId = (await Asset.where({ chatId, kind: "upload" }).select("id").first())!.id;
  const fill = (caller: Member = teamA, adId: string = ad, chat: string = chatId) => queueFill(caller, { chatId: chat, requestId: randomUUID(), adId });
  const fills = () => Generation.where({ chatId, action: "fill" }).select("id", "status").all();
  const adsOf = async () => (await getChat(workspaceId, chatId, all))!.messages.flatMap((m) => m.variations);
  const versions = async () => (await adsOf()).flatMap((v) => (v.status === "succeeded" && !v.wideOf ? [`${v.id}:${v.version}`] : [])).join();

  const saved = await setHeadline(workspaceId, chatId, ad, { text: "Glow", position: "bottom" });
  const row = await Asset.first({ generationId: ad });
  report(saved && row?.headline === "Glow" && row.headlinePosition === "bottom", "A headline is saved on the ad", row?.headline ?? "none");

  await chooseAd(workspaceId, chatId, other);
  const before = { versions: await versions(), chosen: (await Chat.first({ id: chatId }))!.selectedAssetId };
  const twice = await Promise.all([fill(teamA), fill(teamB)]);
  const made = await fills();
  report(twice.every((r) => r.ok) && made.length === 1, "Two teammates extending an ad at once make one job", `${made.length} job`);
  await claimJob(workspaceId, made[0].id);
  report((await fill()).ok && (await fills()).length === 1, "Asking again while it runs adds none", "1 job");
  const busy = await fill(teamA, other);
  report(!busy.ok && busy.reason === "busy", "Another ad has to wait", busy);

  await failJob(workspaceId, made[0].id, "running", "timed_out");
  const second = await fill();
  const newer = second.ok ? second.jobIds[0] : "";
  const late = await retryFailedJob(teamA, made[0].id);
  report(late.ok && late.jobIds.length === 0 && (await fills()).length === 2, "Retrying an old failed one adds nothing while a newer one lives", late);
  await failJob(workspaceId, newer, "queued", "timed_out");
  const retried = firstJob(await retryFailedJob(teamB, newer));
  report((await Generation.first({ id: retried }))?.action === "fill", "A failed one can be tried again", "fill");
  await finishIn(retried);
  const again = [await fill(teamA), await fill(teamB)];
  report(again.every((r) => r.ok && r.jobIds.length === 0) && (await fills()).length === 3, "Once made it is reused: asking again starts nothing", again);

  const after = { versions: await versions(), chosen: (await Chat.first({ id: chatId }))!.selectedAssetId };
  report(JSON.stringify(after) === JSON.stringify(before), "The chosen ad and the version numbers stay", "same");
  const wide = (await adsOf()).find((v) => v.id === retried);
  const wideRow = await Asset.first({ generationId: retried });
  report(wide?.status === "succeeded" && wide.wideOf === ad && wide.version === 1 && wide.headline?.text === "Glow" && wideRow?.headline === null, "It shows its ad's version and headline, and stores none", wide?.wideOf === ad);
  const assets = (await Asset.where({ chatId }).select("id").all()).length;
  await setHeadline(workspaceId, chatId, ad, { text: "Shine", position: "top" });
  const renamed = (await adsOf()).find((v) => v.id === retried);
  report(renamed?.status === "succeeded" && renamed.headline?.text === "Shine", "A new headline reaches the 16 by 9 image", "Shine");
  await setHeadline(workspaceId, chatId, ad, null);
  const cleared = await Asset.first({ generationId: ad });
  report(cleared?.headline === null && cleared.headlinePosition === null, "Removing it empties both columns", "null");
  report((await Asset.where({ chatId }).select("id").all()).length === assets, "Headlines add no images", `${assets} assets`);

  const onWide = [
    await fill(teamA, retried),
    await queueEdit(teamA, { chatId, requestId: randomUUID(), adId: retried, action: "edit", prompt: "x" }),
    await chooseAd(workspaceId, chatId, retried),
    await setHeadline(workspaceId, chatId, retried, { text: "x", position: "top" }),
  ];
  const missing = '{"ok":false,"reason":"missing"}';
  report(JSON.stringify(onWide) === `[${missing},${missing},false,false]`, "A 16 by 9 image can't be extended, edited, chosen or given a headline", onWide);
  const elsewhere = await makeChat(teamA);
  const bad: Record<string, [Member, string, string]> = {
    "another workspace's ad": [personalA, chatId, other],
    "an ad of another chat": [teamA, elsewhere.chatId, other],
    "a product photo": [teamA, chatId, photoId],
    "a made up ad": [teamA, chatId, randomUUID()],
  };
  for (const [what, [caller, chat, adId]] of Object.entries(bad)) {
    const answer = [await fill(caller, adId, chat), await setHeadline(caller.workspaceId, chat, adId, { text: "x", position: "top" })];
    report(JSON.stringify(answer) === `[${missing},false]`, `Can't extend or title ${what}`, answer);
  }
  await Chat.where({ id: chatId }).updateAll({ deletedAt: new Date() });
  const gone = [await fill(teamA, other), await setHeadline(workspaceId, chatId, other, { text: "x", position: "top" })];
  report(JSON.stringify(gone) === `[${missing},false]`, "Nor an ad of a deleted chat", gone);
  // checkTeams expects the team to have no other chats.
  await Chat.where({ workspaceId }).deleteAll();
}

/** What every read and write answers about one chat. Run it before the real caller changes anything. */
async function probe(caller: Member, target: { chatId: string; messageId: string; doneAd: string; failedAd: string; queuedAd: string }) {
  const { chatId, messageId, doneAd, failedAd, queuedAd } = target;
  const { workspaceId } = caller;
  return JSON.stringify({
    listed: (await listChats(workspaceId, all)).chats.some((chat) => chat.id === chatId),
    read: await getChat(workspaceId, chatId, all),
    poll: await getMessageVariations(workspaceId, messageId, all),
    send: await sendPromptToChat(caller, { chatId, requestId: randomUUID(), prompt: "x", count: 2 }),
    edit: await queueEdit(caller, { chatId, requestId: randomUUID(), adId: doneAd, action: "edit", prompt: "x" }),
    choose: await chooseAd(workspaceId, chatId, doneAd),
    retry: await retryFailedJob(caller, failedAd),
    claim: await claimJob(workspaceId, queuedAd),
    complete: await completeJob(workspaceId, queuedAd, fakeImage(queuedAd)),
    fail: await failJob(workspaceId, queuedAd, "queued", "timed_out"),
  });
}

async function checkTeams() {
  console.log("Teams");
  /** A chat with one finished, one failed and, after a retry, one queued ad. */
  async function fullChat(caller: Member) {
    const { chatId, jobIds } = await makeChat(caller);
    const { workspaceId } = caller;
    await claimJob(workspaceId, jobIds[0]);
    await completeJob(workspaceId, jobIds[0], fakeImage(jobIds[0]));
    await failJob(workspaceId, jobIds[1], "queued", "timed_out");
    const retried = firstJob(await retryFailedJob(caller, jobIds[1]));
    const messageId = (await jobsOf(chatId))[0].messageId;
    return { chatId, messageId, doneAd: jobIds[0], failedAd: jobIds[1], queuedAd: retried };
  }
  const shared = await fullChat(teamA);
  const own = await fullChat(personalA);
  const madeUp = { chatId: randomUUID(), messageId: randomUUID(), doneAd: randomUUID(), failedAd: randomUUID(), queuedAd: randomUUID() };
  const nothing = await probe(personalB, madeUp);
  const snapshot = async () => JSON.stringify([await jobsOf(shared.chatId), await jobsOf(own.chatId), await Chat.where((c) => c.id.in([shared.chatId, own.chatId])).orderBy((c) => c.id.asc()).all()]);
  const before = await snapshot();
  report((await probe(personalA, shared)) === nothing, "The team's chat isn't in its maker's Personal", "every answer like a made up id");
  report((await probe(teamA, own)) === nothing, "A Personal chat isn't in the team, even for its maker", "every answer like a made up id");
  report((await probe(teamB, own)) === nothing, "A teammate can't reach it either", "every answer like a made up id");
  report((await probe(personalB, shared)) === nothing, "The team's chat isn't in a teammate's Personal", "every answer like a made up id");
  report((await probe(paidMember(userB, `org_check_${run}_other`), shared)) === nothing, "Nor in another team", "every answer like a made up id");
  report((await snapshot()) === before, "Those attempts changed nothing", "same rows");

  const listed = (await listChats(teamB.workspaceId, all)).chats.map((chat) => chat.id);
  report(listed.join() === shared.chatId, "A teammate sees exactly the team's chats", `${listed.length} chat`);
  await failJob(teamA.workspaceId, shared.queuedAd, "queued", "timed_out");

  const race = await Promise.all([teamA, teamB].map((caller) => sendPromptToChat(caller, { chatId: shared.chatId, requestId: randomUUID(), prompt: caller.userId, count: 2 })));
  report(race.filter((r) => r.ok).length === 1, "Two teammates sending at once: one wins", race.map((r) => (r.ok ? "ok" : r.reason)));
  const queued = async () => (await Generation.where({ chatId: shared.chatId, status: "queued" }).select("id", "userId", "periodStart").all());
  for (const job of await queued()) await failJob(teamA.workspaceId, job.id, "queued", "timed_out");

  const sent = await sendPromptToChat(teamB, { chatId: shared.chatId, requestId: randomUUID(), prompt: "from B", count: 2 });
  const bJobs = await queued();
  report(sent.ok && bJobs.length === 2 && bJobs.every((job) => job.userId === userB), "A teammate's jobs say who asked, in someone else's chat", bJobs.map((job) => (job.userId === userB ? "B" : "A")));
  const messages = (await getChat(teamA.workspaceId, shared.chatId, all))!.messages;
  const said = messages.filter((m) => m.role === "user").map((m) => (m.senderId === userA ? "A" : m.senderId === userB ? "B" : "?"));
  report(said[0] === "A" && said.at(-1) === "B" && !said.includes("?"), "Each prompt has its sender", said);
  report(messages.every((m) => (m.role === "user") === (m.senderId !== null)), "Replies have none", "null");

  for (const job of bJobs) await failJob(teamA.workspaceId, job.id, "queued", "timed_out");
  const retries = await Promise.all([retryFailedJob(teamA, bJobs[0].id), retryFailedJob(teamB, bJobs[0].id)]);
  const attempts = await Generation.where({ retryOfId: bJobs[0].id }).select("id", "userId").all();
  report(retries.every((r) => r.ok) && attempts.length === 1, "Two teammates trying again at once make one job", `${attempts.length} job`);
  const stuck = await getMessageVariations(teamA.workspaceId, (await Generation.first({ id: bJobs[0].id }))!.messageId, all);
  await recoverJobs(teamA.workspaceId, stuck!.liveJobs);
  report((await statusOf(attempts[0].id)) === "failed", "Any teammate's open tab ends a stuck job", "failed");

  const refusals = await Promise.allSettled([
    Asset.where({ generationId: shared.doneAd }).update({ workspaceId: userA }),
    Generation.where({ id: shared.doneAd }).update({ workspaceId: userA }),
    Message.create({ chatId: shared.chatId, position: 99, role: "user", text: "no sender" }),
    Chat.create({ id: randomUUID(), workspaceId: "someone", title: "x" }),
  ]);
  const states = refusals.map((r) => (r.status === "rejected" ? (r.reason as { sqlState?: string }).sqlState : "saved"));
  report(states.join() === "23503,23503,23514,23514", "The database refuses rows of two workspaces, a prompt without a sender and a made up owner", states);
}

async function check() {
  console.log("Sending");
  const a = await makeChat(personalA);
  const busy = await sendPromptToChat(personalA, { chatId: a.chatId, requestId: randomUUID(), prompt: "next", count: 2 });
  report(!busy.ok && busy.reason === "busy", "A chat with waiting ads refuses a new send", busy);
  await failAll(a.jobIds);

  const same = { chatId: a.chatId, requestId: randomUUID(), prompt: "same", count: 2 };
  const twice = await Promise.all([sendPromptToChat(personalA, same), sendPromptToChat(personalA, same)]);
  const messages = await Message.where({ chatId: a.chatId }).select("id").all();
  const jobs = await jobsOf(a.chatId);
  report(twice.every((r) => r.ok), "The same send twice at once is accepted twice", twice.map((r) => r.ok));
  report(messages.length === 4 && jobs.length === 4, "and makes one message pair and 2 jobs", `${messages.length - 2} messages, ${jobs.length - 2} jobs`);
  const queued = jobs.filter((job) => job.status === "queued").map((job) => job.id);
  await failAll(queued);

  const race = await Promise.all(
    ["one", "two"].map((prompt) => sendPromptToChat(personalA, { chatId: a.chatId, requestId: randomUUID(), prompt, count: 2 })),
  );
  report(race.filter((r) => r.ok).length === 1, "Two different sends at once: one wins, one waits", race.map((r) => (r.ok ? "ok" : r.reason)));
  const raced = (await jobsOf(a.chatId)).filter((job) => job.status === "queued").map((job) => job.id);

  console.log("Status");
  const claims = await Promise.all([claimJob(personalA.workspaceId, raced[0]), claimJob(personalA.workspaceId, raced[0])]);
  report(claims.filter(Boolean).length === 1, "A job claimed twice at once is claimed once", claims.map(Boolean));
  const image = { publicId: `generations/${raced[0]}`, cloudinaryAssetId: randomUUID(), width: 1024, height: 1280, format: "png", bytes: 1 };
  const completions = await Promise.allSettled([completeJob(personalA.workspaceId, raced[0], image), completeJob(personalA.workspaceId, raced[0], image)]);
  const assets = await Asset.where({ generationId: raced[0] }).select("id").all();
  report(assets.length === 1 && (await statusOf(raced[0])) === "succeeded", "Completed twice at once, it has one image", completions.map((c) => (c.status === "fulfilled" ? c.value : "error")));
  const chat = await Chat.first({ id: a.chatId });
  report(chat?.selectedAssetId === assets[0]?.id, "The first finished ad becomes the chosen one", chat?.selectedAssetId ?? "none");
  const late = [await failJob(personalA.workspaceId, raced[0], "running", "timed_out"), await claimJob(personalA.workspaceId, raced[0])];
  report(!late[0] && !late[1] && (await statusOf(raced[0])) === "succeeded", "A finished job can't change", late);

  console.log("Failing and trying again");
  await runJobs(personalA.workspaceId, [raced[1]]);
  const refused = await Generation.first({ id: raced[1] });
  report(refused?.failureCode === "provider_unavailable" && refused.providerTaskId === null, "A start Cloudinary refuses fails the job", refused?.failureCode ?? "none");
  const retries = await Promise.all([retryFailedJob(personalA, raced[1]), retryFailedJob(personalA, raced[1])]);
  const attempts = await Generation.where({ retryOfId: raced[1] }).select("id", "idempotencyKey").all();
  report(attempts.length === 1 && retries.every((r) => r.ok), "Retried twice at once, it gets one new job", retries);
  report(attempts[0]?.idempotencyKey.endsWith(":2"), "The retry keeps its variation number", attempts[0]?.idempotencyKey ?? "none");
  report(!(await retryFailedJob(personalA, raced[0])).ok, "A finished ad can't be retried", "missing");
  const tiles = await getMessageVariations(personalA.workspaceId, refused!.messageId, all);
  report(
    tiles?.variations.map((v) => v.id).join() === [raced[0], attempts[0].id].join(),
    "The retry takes the failed tile's place",
    tiles?.variations.map((v) => v.status) ?? "none",
  );

  console.log("Recovering");
  const b = await makeChat(personalA);
  await claimJob(personalA.workspaceId, b.jobIds[0]);
  const live = await getMessageVariations(personalA.workspaceId, (await jobsOf(b.chatId))[0].messageId, all);
  await recoverJobs(personalA.workspaceId, live!.liveJobs);
  const ended = await jobsOf(b.chatId);
  report(live!.liveJobs.length === 2 && ended.every((job) => job.failureCode === "timed_out"), "A stuck waiting job and a stuck running job both end", ended.map((job) => job.status));

  console.log("Ownership");
  const stolen = [
    await sendPromptToChat(personalB, { chatId: b.chatId, requestId: randomUUID(), prompt: "x", count: 2 }),
    await sendPromptToChat(personalB, { chatId: randomUUID(), requestId: randomUUID(), prompt: "x", count: 2 }),
  ];
  report(JSON.stringify(stolen[0]) === JSON.stringify(stolen[1]) && !stolen[0].ok, "Another user's chat looks like a missing one", stolen[0]);
  report((await getMessageVariations(personalB.workspaceId, ended[0].messageId, all)) === null, "Another user can't read the tiles", "null");
  report(!(await retryFailedJob(personalB, b.jobIds[0])).ok, "Another user can't try again", "missing");
  report((await claimJob(personalB.workspaceId, attempts[0].id)) === null, "Another user can't claim a job", "null");
  await Chat.where({ id: b.chatId }).updateAll({ deletedAt: new Date() });
  const gone = [
    await getMessageVariations(personalA.workspaceId, ended[0].messageId, all),
    await retryFailedJob(personalA, b.jobIds[0]),
    await sendPromptToChat(personalA, { chatId: b.chatId, requestId: randomUUID(), prompt: "x", count: 2 }),
  ];
  report(gone[0] === null && JSON.stringify(gone[1]) === JSON.stringify(stolen[0]) && JSON.stringify(gone[2]) === JSON.stringify(stolen[0]), "A deleted chat looks like a missing one", gone);

  await checkEdits();
  await checkSizes();
  await checkTeams();

  const ledger = await readLedger([userA, userB, team]);
  report(ledger.ok && ledger.entries.length > 0, "What was used equals the ledger", ledger.months);
}

async function cleanUp() {
  await removeRows([userA, userB, team], [userA, userB]);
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
