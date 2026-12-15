/**
 * npm run check:credits
 *
 * Proves, on the real database, that paid actions never charge twice, never
 * pass the limit and always give back what a failed job cost, also when many
 * requests arrive at once. It makes no images. It uses made up users and a
 * made up team, and removes only their rows.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createCheckAuthorization } from "@clerk/shared/authorization";
import type { EditAction } from "../lib/actions/edits";
import { currentPeriod } from "../lib/data/credits";
import { claimJob, completeJob, ensureUser, failJob, orNotEnough, queueAds, queueEdit, queueFill, retryFailedJob, sendPromptToChat, type SendResult } from "../lib/data/generations";
import { getChat, getUsage, listChats } from "../lib/data/studio";
import { entitlementsFrom, toMember, type Member } from "../lib/entitlements";
import { recoverJobs } from "../lib/jobs/recover";
import { toCaller } from "../lib/workspace";
import { db } from "../prisma/db";
import { paidMember, readLedger, removeRows } from "./shared/workspaces";

const run = randomUUID().slice(0, 8);
const users = ["a", "b", "c", "d", "e", "f"].map((name) => `user_check_${run}_${name}`);
const [userA, userB, userC, userD, userE, userF] = users;
const team = `org_check_${run}`;
const { Chat, Message, Asset, Generation, UsagePeriod, CreditEntry } = db.orm.public;

let failures = 0;
function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
}

/** The same member with another monthly limit, so a test needs few jobs to reach it. */
const withLimit = (member: Member, generations: number): Member => ({
  ...member,
  entitlements: { ...member.entitlements, generations },
});
const usedBy = async (workspaceId: string, periodStart = currentPeriod()) =>
  (await UsagePeriod.first({ workspaceId, periodStart }))?.used ?? 0;
const entriesOf = (generationId: string) => CreditEntry.where({ generationId }).select("reason", "amount").all();
const summary = (results: SendResult[]) => results.map((r) => (r.ok ? `ok:${r.jobIds.length}` : r.reason));
const times = <T>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index));

const fakeImage = (id: string) => ({
  publicId: `generations/${id}`,
  cloudinaryAssetId: randomUUID(),
  width: 1024,
  height: 1280,
  format: "png",
  bytes: 1,
});

/** A new chat with paid ads in it, as startChat saves it. */
async function startChat(member: Member, count = 2) {
  const { userId, workspaceId } = member;
  const chatId = randomUUID();
  return orNotEnough(() =>
    db.transaction(async (tx) => {
      await ensureUser(tx, userId);
      await tx.orm.public.Chat.create({ id: chatId, workspaceId, title: "check:credits" });
      const photo = await tx.orm.public.Asset.create({ workspaceId, chatId, kind: "upload", ...fakeImage(randomUUID()) });
      const jobIds = await queueAds(tx, member, { chatId, position: 1, prompt: "check", count, sourceAssetId: photo.id, withPhoto: true, requestKey: randomUUID() });
      return { ok: true as const, chatId, jobIds };
    }),
  );
}

async function finish(member: Member, id: string) {
  await claimJob(member.workspaceId, id);
  await completeJob(member.workspaceId, id, fakeImage(id));
}

/** A chat whose ads are done, so it can take the next paid action. */
async function idleChat(member: Member) {
  const chat = await startChat(member);
  if (!chat.ok) throw new Error("The test chat didn't fit the limit.");
  for (const id of chat.jobIds) await finish(member, id);
  return chat;
}

function checkPlans() {
  console.log("Plans, read by Clerk's own has()");
  /** pla and fea as Clerk writes them in the session token: u: for the person, o: for the team. */
  const read = (orgId: string | null, plans: string, features: string) =>
    entitlementsFrom(
      createCheckAuthorization({ userId: userA, orgId, orgRole: orgId && "org:member", orgPermissions: [], factorVerificationAge: null, features, plans }),
      orgId !== null,
    );
  const paid = (scope: string) => ["four_variations", "hd_download", "full_history"].map((f) => `${scope}:${f}`).join();
  const cases: Array<[string, ReturnType<typeof read>, string]> = [
    ["Personal without a plan is Free", read(null, "u:free_user", ""), "free 10 2 false 30"],
    ["Personal with Pro", read(null, "u:pro", paid("u")), "pro 200 4 true null"],
    ["A team without a plan can't make ads", read(team, "u:free_user,o:free_org", ""), "unpaid_team 0 2 false 30"],
    ["A member's own Pro doesn't help an unpaid team", read(team, "u:pro,o:free_org", paid("u")), "unpaid_team 0 2 false 30"],
    ["A paid team", read(team, "u:free_user,o:team", paid("o")), "team 600 4 true null"],
    ["A paid team doesn't help Personal", read(null, "u:free_user", ""), "free 10 2 false 30"],
    ["A token without any plan is Free", read(null, "", ""), "free 10 2 false 30"],
  ];
  for (const [what, e, want] of cases) {
    const got = [e.plan, e.generations, e.maxVariations, e.hdDownload, e.historyDays].map(String).join(" ");
    report(got === want, what, got);
  }
}

async function checkLimit() {
  console.log("The limit");
  const rich = paidMember(userA);
  const chats = [];
  for (let i = 0; i < 5; i++) chats.push(await idleChat(rich));
  const start = await usedBy(userA);
  report(start === 10, "5 new chats with 2 ads each use 10", start);

  // Room for one prompt of 2 ads.
  const member = withLimit(rich, 12);
  const race = await Promise.all(chats.map((chat) => sendPromptToChat(member, { chatId: chat.chatId, requestId: randomUUID(), prompt: "race", count: 2 })));
  const live = await Generation.where({ workspaceId: userA, status: "queued" }).select("id", "chatId").all();
  report(race.filter((r) => r.ok).length === 1 && live.length === 2, "Five prompts at once with room for one: one starts", summary(race));
  report((await usedBy(userA)) === 12, "and exactly the limit is used", await usedBy(userA));

  const idle = chats.find((chat) => chat.chatId !== live[0].chatId)!;
  const before = (await Message.where({ chatId: idle.chatId }).select("id").all()).length;
  const refused = await sendPromptToChat(member, { chatId: idle.chatId, requestId: randomUUID(), prompt: "no", count: 2 });
  const after = (await Message.where({ chatId: idle.chatId }).select("id").all()).length;
  report(!refused.ok && refused.reason === "limit" && refused.left === 0 && before === after, "A refused prompt saves no message and no job", refused);
  const partly = await sendPromptToChat(withLimit(rich, 15), { chatId: idle.chatId, requestId: randomUUID(), prompt: "no", count: 4 });
  report(!partly.ok && partly.reason === "limit" && partly.needed === 4 && partly.left === 3, "4 ads with 3 left makes none", partly);

  const free = { ...rich, entitlements: entitlementsFrom(() => false, false) };
  const many = await sendPromptToChat(free, { chatId: idle.chatId, requestId: randomUUID(), prompt: "no", count: 4 });
  report(!many.ok && many.reason === "variations", "Free can't ask for 4 variations", many);
  const usage = await getUsage(rich.workspaceId, free.entitlements);
  report(usage.remaining === 0 && usage.used === 12, "After a downgrade nothing is left, and what was used stays", usage);

  for (const job of live) await failJob(rich.workspaceId, job.id, "queued", "timed_out");
  report((await usedBy(userA)) === 10, "Both failing gives 2 back", await usedBy(userA));
  const four = await sendPromptToChat(rich, { chatId: idle.chatId, requestId: randomUUID(), prompt: "four", count: 4 });
  report(four.ok && four.jobIds.length === 4 && (await usedBy(userA)) === 14, "4 variations make 4 jobs and cost 4", summary([four]));

  // Five brand new chats at once, in a month that has no row yet.
  const fresh = withLimit(paidMember(userB), 2);
  const starts = await Promise.all(times(5, () => startChat(fresh)));
  const saved = await Chat.where({ workspaceId: userB }).select("id").all();
  report(starts.filter((r) => r.ok).length === 1 && saved.length === 1 && (await usedBy(userB)) === 2, "Five first chats at once with room for one: one is saved", starts.map((r) => r.ok));
}

async function checkRepeats() {
  console.log("Repeats");
  const rich = paidMember(userC);
  const chat = await idleChat(rich);
  const member = withLimit(rich, 4);
  const same = { chatId: chat.chatId, requestId: randomUUID(), prompt: "same", count: 2 };
  const five = await Promise.all(times(5, () => sendPromptToChat(member, same)));
  report(five.every((r) => r.ok) && (await usedBy(userC)) === 4, "The same prompt five times at once is charged once", summary(five));
  const late = await sendPromptToChat(member, same);
  report(late.ok && late.jobIds.length === 0 && (await usedBy(userC)) === 4, "Again with nothing left it is still accepted, and free", summary([late]));

  const [first, second] = five.flatMap((r) => (r.ok ? r.jobIds : []));
  await finish(rich, second);
  const fails = await Promise.all([
    ...times(5, () => failJob(rich.workspaceId, first, "queued", "timed_out")),
    recoverJobs(rich.workspaceId, [{ id: first, status: "queued", since: new Date() }]),
  ]);
  report(fails.filter((r) => r === true).length <= 1 && (await usedBy(userC)) === 3, "One job failed six times at once gives back 1", await entriesOf(first));

  const retries = await Promise.all(times(5, () => retryFailedJob(member, first)));
  report(retries.every((r) => r.ok) && (await usedBy(userC)) === 4, "Try again clicked five times is charged once", summary(retries));
  const retried = retries.flatMap((r) => (r.ok ? r.jobIds : []))[0];
  const full = await retryFailedJob(member, first);
  report(full.ok && full.jobIds.length === 0, "Clicked again with nothing left, it is free", summary([full]));
  await claimJob(rich.workspaceId, retried);
  const ends = await Promise.all([completeJob(rich.workspaceId, retried, fakeImage(retried)), failJob(rich.workspaceId, retried, "running", "timed_out")]);
  const status = (await Generation.first({ id: retried }))?.status;
  const used = await usedBy(userC);
  report(ends.filter(Boolean).length === 1 && used === (status === "succeeded" ? 4 : 3), "Finishing and failing at once: kept and paid, or failed and returned", `${status}, ${used} used`);

  const duplicate = await CreditEntry.create({ workspaceId: userC, periodStart: currentPeriod(), generationId: first, amount: -1, reason: "refund" }).then(
    () => "saved",
    (error: { sqlState?: string }) => error.sqlState ?? "other",
  );
  report(duplicate === "23505", "The database itself refuses a second refund", duplicate);
}

async function checkActions() {
  console.log("Every paid action");
  const rich = paidMember(userD);
  const chat = await idleChat(rich);
  const adId = chat.jobIds[0];
  for (const action of ["edit", "background", "remove"] satisfies EditAction[]) {
    const before = await usedBy(userD);
    const request = { chatId: chat.chatId, requestId: randomUUID(), adId, action, prompt: "warmer" };
    const none = await queueEdit(withLimit(rich, before), { ...request, requestId: randomUUID() });
    const twice = await Promise.all([queueEdit(rich, request), queueEdit(rich, request)]);
    const cost = (await usedBy(userD)) - before;
    report(!none.ok && none.reason === "limit" && twice.every((r) => r.ok) && cost === 1, `${action}: refused with none left, and a double click costs 1`, cost);
    for (const id of twice.flatMap((r) => (r.ok ? r.jobIds : []))) await finish(rich, id);
  }
  const before = await usedBy(userD);
  const fill = (member: Member) => queueFill(member, { chatId: chat.chatId, requestId: randomUUID(), adId });
  const none = await fill(withLimit(rich, before));
  const five = await Promise.all(times(5, () => fill(rich)));
  report(!none.ok && none.reason === "limit" && five.every((r) => r.ok) && (await usedBy(userD)) === before + 1, "16:9: refused with none left, and five requests cost 1", summary(five));
}

async function checkTeams() {
  console.log("Who pays");
  const [e, f] = [paidMember(userE, team), paidMember(userF, team)];
  const chatE = await idleChat(e);
  const chatF = await idleChat(f);
  report((await usedBy(team)) === 4 && (await usedBy(userE)) === 0 && (await usedBy(userF)) === 0, "Two members spend the team's generations, not their own", await usedBy(team));
  const race = await Promise.all(
    [[e, chatE], [f, chatF]].map(([member, chat]) =>
      sendPromptToChat(withLimit(member as Member, 6), { chatId: (chat as typeof chatE).chatId, requestId: randomUUID(), prompt: "last", count: 2 }),
    ),
  );
  report(race.filter((r) => r.ok).length === 1 && (await usedBy(team)) === 6, "Two members after the last two: one gets them", summary(race));

  // The plan ends while the ads are being made.
  const unpaid: Member = toMember(toCaller(userE, team), (check) => "plan" in check && check.plan === "user:pro", "org:admin");
  const jobs = race.flatMap((r) => (r.ok ? r.jobIds : []));
  await finish(e, jobs[0]);
  await failJob(e.workspaceId, jobs[1], "queued", "timed_out");
  report((await usedBy(team)) === 5, "A job that fails after the plan ended is still given back", await usedBy(team));
  const paidActions = [
    await startChat(unpaid),
    await sendPromptToChat(unpaid, { chatId: chatE.chatId, requestId: randomUUID(), prompt: "x", count: 2 }),
    await queueEdit(unpaid, { chatId: chatE.chatId, requestId: randomUUID(), adId: chatE.jobIds[0], action: "remove", prompt: "x" }),
    await queueFill(unpaid, { chatId: chatE.chatId, requestId: randomUUID(), adId: chatE.jobIds[0] }),
    await retryFailedJob(unpaid, jobs[1]),
  ];
  report(paidActions.every((r) => !r.ok && r.reason === "limit") && (await usedBy(team)) === 5, "An unpaid team can't do any paid action, also with a Pro member", paidActions.map((r) => (r.ok ? "ok" : r.reason)));
  report((await getChat(unpaid.workspaceId, chatE.chatId, unpaid.entitlements)) !== null, "It can still open its chats", "open");
}

async function checkMonthsAndHistory() {
  console.log("Months and history");
  const member = paidMember(userB);
  // A job charged in November that fails now.
  const november = "2026-11-01";
  const id = randomUUID();
  const chat = (await Chat.where({ workspaceId: userB }).select("id").first())!;
  const like = (await Generation.where({ chatId: chat.id }).first())!;
  await UsagePeriod.create({ workspaceId: userB, periodStart: november, used: 1 });
  await Generation.create({ id, workspaceId: userB, userId: userB, chatId: chat.id, messageId: like.messageId, sourceAssetId: like.sourceAssetId, action: "generate", prompt: "x", status: "queued", idempotencyKey: id, cost: 1, periodStart: november });
  await CreditEntry.create({ workspaceId: userB, periodStart: november, generationId: id, amount: 1, reason: "charge" });
  const now = await usedBy(userB);
  await failJob(member.workspaceId, id, "queued", "timed_out");
  report((await usedBy(userB, november)) === 0 && (await usedBy(userB)) === now, "A job from last month gives back to last month", `${await usedBy(userB, november)} in November`);

  const free = entitlementsFrom(() => false, false);
  const old = new Date(Date.now() - 31 * 24 * 60 * 60_000);
  await Chat.where({ id: chat.id }).updateAll({ updatedAt: old });
  const onFree = await listChats(member.workspaceId, free);
  const onPro = await listChats(member.workspaceId, member.entitlements);
  const opened = [await getChat(member.workspaceId, chat.id, free), await getChat(member.workspaceId, chat.id, member.entitlements)];
  report(onFree.chats.length === 0 && onFree.hasHidden && opened[0] === null, "Free hides a chat after 30 days and says so", `${onFree.chats.length} shown`);
  report(onPro.chats.length === 1 && !onPro.hasHidden && opened[1] !== null, "Pro shows it again", `${onPro.chats.length} shown`);
  const sizes = await Promise.all([free, member.entitlements].map(async (entitlements) => {
    const done = paidMember(userD);
    const chatId = (await Asset.where({ workspaceId: userD, kind: "generated" }).select("chatId").first())!.chatId;
    const ad = (await getChat(done.workspaceId, chatId, entitlements))!.messages.flatMap((m) => m.variations).find((v) => v.status === "succeeded");
    if (ad?.status !== "succeeded") return "none";
    const urls = [ad.image.src, ad.original.src, ad.original.downloadSrc, ad.crops!["1:1"].downloadSrc, ad.crops!["4:5"].src];
    return `${ad.original.width}x${ad.original.height}, ${urls.filter((url) => url.includes("c_limit,h_800,w_800")).length} of ${urls.length} capped`;
  }));
  report(sizes.join(" | ") === "640x800, 5 of 5 capped | 1024x1280, 0 of 5 capped", "Every Free URL is capped at 800 px, and no Pro URL is", sizes);
}

async function main() {
  try {
    checkPlans();
    await checkLimit();
    await checkRepeats();
    await checkActions();
    await checkTeams();
    await checkMonthsAndHistory();

    console.log("The ledger");
    const ledger = await readLedger([...users, team]);
    report(ledger.ok && ledger.months.length >= 6, "In every month, what was used equals the ledger", ledger.months);
    const jobs = await Generation.where((g) => g.workspaceId.in([...users, team])).select("id", "status").all();
    const wrong = jobs.filter((job) => {
      const reasons = ledger.entries.filter((e) => e.generationId === job.id).map((e) => e.reason).toSorted().join();
      return reasons !== (job.status === "failed" ? "charge,refund" : "charge");
    });
    report(wrong.length === 0, "Each job has one charge, and a refund exactly when it failed", `${jobs.length} jobs`);
  } finally {
    await removeRows([...users, team], users);
    await db.close();
  }
  console.log(failures === 0 ? "\ncheck:credits passed." : `\ncheck:credits failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
