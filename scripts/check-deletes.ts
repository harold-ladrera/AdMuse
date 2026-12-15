/**
 * npm run check:deletes
 *
 * Proves, on the real database and Cloudinary account, that deleting a chat or
 * an account removes exactly what it should, and that a delete which stops at
 * any step finishes when it is tried again. Clerk is a stand-in, the users and
 * the team are made up, and it makes no ads. It removes only its own rows and files.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cleanChat, eraseBefore } from "../lib/account/clean-chats";
import { deleteAccount, services } from "../lib/account/delete";
import { getCloudinary } from "../lib/cloudinary/client";
import { resultPublicId } from "../lib/cloudinary/generations";
import { destroyFiles, listUploads, resultFiles } from "../lib/cloudinary/erase";
import { signUpload, uploadPublicId } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";
import { startChatWithPhoto } from "../lib/data/chats";
import { deleteChat, erasePersonalRows, findChatsToErase, findLiveJobs, isAccountDeleting } from "../lib/data/deletes";
import { claimJob, completeJob, failJob, sendPromptToChat } from "../lib/data/generations";
import { getChat, getUsage, listChats } from "../lib/data/studio";
import type { Member } from "../lib/entitlements";
import { db } from "../prisma/db";
import { paidMember, readLedger, removeRows } from "./shared/workspaces";

const run = randomUUID().slice(0, 8);
const team = `org_check_${run}`;
const users: string[] = [];
const jobs: string[] = [];
const { sdk } = getCloudinary();
const { Chat, Asset, Generation, CreditEntry, UsagePeriod, Message } = db.orm.public;
const photo = readFileSync("public/studio-samples/var-2.png");

let failures = 0;
function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
}

function newUser(): string {
  const id = `user_check_${run}_${users.length}`;
  users.push(id);
  return id;
}

async function upload(userId: string): Promise<string> {
  const { uploadId, url, fields } = signUpload(userId, randomUUID());
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  body.set("file", new Blob([photo]));
  const response = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Upload failed: ${response.status}`);
  return uploadId;
}

/** Stores a picture where Cloudinary would put a job's result. */
async function storeResult(generationId: string, type: "authenticated" | "upload") {
  const stored = await sdk.uploader.upload("public/studio-samples/var-3.png", {
    public_id: resultPublicId(generationId),
    type,
    asset_folder: "generations",
  });
  return {
    publicId: stored.public_id as string,
    cloudinaryAssetId: stored.asset_id as string,
    width: stored.width as number,
    height: stored.height as number,
    format: stored.format as string,
    bytes: stored.bytes as number,
  };
}

async function exists(publicId: string, type: "authenticated" | "upload" = "authenticated"): Promise<boolean> {
  try {
    await sdk.api.resource(publicId, { resource_type: "image", type });
    return true;
  } catch (error) {
    if ((error as { error?: { http_code?: number } }).error?.http_code === 404) return false;
    throw error;
  }
}

/** A chat with one finished ad and one failed job that left a public image behind. */
async function startChat(member: Member) {
  const uploadId = await upload(member.userId);
  const started = await startChatWithPhoto(member, { uploadId, prompt: "check:deletes", count: 2 });
  if (!started.ok) throw new Error(`The test chat wasn't saved: ${started.reason}`);
  const [done, failed] = started.jobIds;
  jobs.push(done, failed);
  await claimJob(member.workspaceId, done);
  await completeJob(member.workspaceId, done, await storeResult(done, "authenticated"));
  await claimJob(member.workspaceId, failed);
  await failJob(member.workspaceId, failed, "running", "timed_out");
  await storeResult(failed, "upload");
  return { chatId: started.chatId, photoId: uploadPublicId(member.userId, uploadId), done, failed };
}

async function countRows(workspaceId: string) {
  const counts = await Promise.all([
    Chat.where({ workspaceId }).select("id").all(),
    Asset.where({ workspaceId }).select("id").all(),
    Generation.where({ workspaceId }).select("id").all(),
    CreditEntry.where({ workspaceId }).select("id").all(),
    UsagePeriod.where({ workspaceId }).select("used").all(),
  ]);
  return counts.map((rows) => rows.length).join();
}

async function checkChats() {
  console.log("Deleting a chat");
  const owner = paidMember(newUser());
  const other = paidMember(newUser());
  const mate = paidMember(other.userId, team);
  const chat = await startChat(owner);
  report(!(await deleteChat(other.workspaceId, chat.chatId)), "Another user can't delete it", "refused");
  report(!(await deleteChat(mate.workspaceId, chat.chatId)), "Nor can a team", "refused");
  report((await getChat(owner.workspaceId, chat.chatId, owner.entitlements)) !== null, "It is still there", "yes");
  const usedBefore = (await getUsage(owner.workspaceId, owner.entitlements)).used;
  const twice = await Promise.all([deleteChat(owner.workspaceId, chat.chatId), deleteChat(owner.workspaceId, chat.chatId)]);
  report(twice.filter(Boolean).length === 1, "Two clicks delete it once", twice);
  const listed = (await listChats(owner.workspaceId, owner.entitlements)).chats.length;
  report(listed === 0 && !(await getChat(owner.workspaceId, chat.chatId, owner.entitlements)), "It is gone from the list and its link", `${listed} listed`);
  const sent = await sendPromptToChat(owner, { chatId: chat.chatId, requestId: randomUUID(), prompt: "more", count: 2 });
  report(!sent.ok && sent.reason === "missing", "Nothing can be sent to it", sent);
  const usedAfter = (await getUsage(owner.workspaceId, owner.entitlements)).used;
  report(usedBefore === 1 && usedAfter === 1, "Spent generations don't come back", `${usedBefore}, then ${usedAfter}`);

  console.log("Erasing deleted chats");
  const before = eraseBefore();
  const setAge = (days: number) =>
    Chat.where({ id: chat.chatId }).updateAndCount({ deletedAt: new Date(Date.now() - days * 24 * 60 * 60_000) });
  const isDue = async () => (await findChatsToErase(before)).find((c) => c.id === chat.chatId);
  await setAge(34);
  report(!(await isDue()), "After 34 days it stays", "not listed");
  await setAge(36);
  const due = await isDue();
  report(Boolean(due), "After 36 days it is due", "listed");
  if (!due) return;
  const url = signedImageUrl(chat.photoId, "thumb");
  const loads = async () => (await fetch(url, { signal: AbortSignal.timeout(30_000) })).status;
  const firstStatus = await loads();
  const erased = await cleanChat(due, before);
  const left = await Promise.all([exists(chat.photoId), exists(resultPublicId(chat.done)), exists(resultPublicId(chat.failed), "upload")]);
  report(erased && !left.includes(true), "Its photo, ad and leftover image are gone", left);
  let lastStatus = 200;
  for (let i = 0; i < 12 && lastStatus === 200; i++) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, 5_000));
    lastStatus = await loads();
  }
  report(firstStatus === 200 && lastStatus !== 200, "Its signed link stopped working, also in the CDN", `${firstStatus}, then ${lastStatus}`);
  const rows = await countRows(owner.workspaceId);
  const ledger = await readLedger([owner.workspaceId]);
  report(rows === "0,0,0,3,1" && ledger.ok, "Its rows are gone, and its credit entries stay and add up", rows);
}

/** Clerk, without Clerk. */
function standIn(onlyAdminOf: string[][] = []) {
  const calls: string[] = [];
  return {
    calls,
    use: {
      ...services,
      findTeamsOnlyAdminOf: async () => onlyAdminOf.shift() ?? [],
      endPersonalPlan: async () => void calls.push("plan"),
      deleteClerkUser: async () => void calls.push("clerk"),
    } satisfies typeof services,
  };
}

async function checkAccounts() {
  console.log("Deleting an account");
  const userId = newUser();
  const personal = paidMember(userId);
  const inTeam = paidMember(userId, team);
  const mate = paidMember(newUser(), team);
  const mine = await startChat(personal);
  const deleted = await startChat(personal);
  await deleteChat(personal.workspaceId, deleted.chatId);
  const shared = await startChat(inTeam);
  const unsent = uploadPublicId(userId, await upload(userId));
  const rowsBefore = await countRows(userId);
  const teamBefore = await countRows(team);

  const refused = await deleteAccount(userId, standIn([["Acme"]]).use);
  const untouched = (await countRows(userId)) === rowsBefore && !(await isAccountDeleting(userId)) && (await exists(unsent));
  report(!refused.ok && refused.reason === "only_admin" && untouched, "A team's only admin is refused and nothing changes", refused);

  // Each try fails one step further than the last one.
  const boom = async (): Promise<never> => {
    throw new Error("made to fail");
  };
  const half: typeof destroyFiles = async (files) => {
    await destroyFiles(files.slice(0, 2));
    return boom();
  };
  const afterDone = <A extends unknown[]>(work: (...args: A) => Promise<unknown>) => async (...args: A): Promise<never> => {
    await work(...args);
    return boom();
  };
  const tries: Array<[string, Partial<typeof services>, (rows: string) => boolean]> = [
    ["ending the plan", { endPersonalPlan: boom }, (rows) => rows === rowsBefore],
    ["listing the photos", { listUploads: boom }, (rows) => rows === rowsBefore],
    ["deleting files, halfway", { destroyFiles: half }, (rows) => rows === rowsBefore],
    ["deleting files, at the end", { destroyFiles: afterDone(destroyFiles) }, (rows) => rows === rowsBefore],
    ["deleting rows", { erasePersonalRows: boom }, (rows) => rows === rowsBefore],
    ["after deleting rows", { erasePersonalRows: afterDone(erasePersonalRows) }, (rows) => rows === "0,0,0,0,0"],
    ["deleting the Clerk user", { deleteClerkUser: boom }, (rows) => rows === "0,0,0,0,0"],
  ];
  for (const [where, broken, isRight] of tries) {
    const clerk = standIn();
    const failed = await deleteAccount(userId, { ...clerk.use, ...broken }).then(() => false, () => true);
    const rows = await countRows(userId);
    report(failed && isRight(rows) && !clerk.calls.includes("clerk"), `It stops at ${where}, with the sign in still there`, rows);
  }
  const send = await startChatWithPhoto(inTeam, { uploadId: await upload(userId), prompt: "check", count: 2 });
  report(!send.ok && send.reason === "deleting", "Meanwhile it can't make ads, also in a team", send);

  const lateAdmin = standIn([[], ["Acme"]]);
  const late = await deleteAccount(userId, lateAdmin.use);
  report(!late.ok && !lateAdmin.calls.includes("clerk"), "Becoming the only admin on the way stops before Clerk", late);

  const last = standIn();
  const finished = await deleteAccount(userId, last.use);
  report(finished.ok && last.calls.at(-1) === "clerk", "Trying again finishes, with Clerk last", last.calls.join(", "));
  const files = [mine, deleted].flatMap((chat) => [
    exists(chat.photoId),
    exists(resultPublicId(chat.done)),
    exists(resultPublicId(chat.failed), "upload"),
  ]);
  const left = (await Promise.all([...files, exists(unsent)])).filter(Boolean).length;
  report(left === 0, "No Personal file is left, also from a deleted chat or never sent", `${left} of 7`);
  const inFolder = await listUploads(userId);
  report(inFolder.join() === shared.photoId, "The upload folder holds only the team's photo", `${inFolder.length} file`);

  const teamFiles = await Promise.all([exists(shared.photoId), exists(resultPublicId(shared.done))]);
  const teamChat = await getChat(mate.workspaceId, shared.chatId, mate.entitlements);
  const senders = await Message.where({ chatId: shared.chatId, role: "user" }).select("senderId").all();
  const teamAfter = await countRows(team);
  report(
    !teamFiles.includes(false) && teamChat !== null && senders[0]?.senderId === userId && teamAfter === teamBefore,
    "The team keeps the chat, its files, sender and usage",
    teamAfter,
  );
  const ledger = await readLedger([team]);
  report(ledger.ok, "The team's ledger still adds up", ledger.months);

  console.log("Running ads");
  const busyUser = paidMember(newUser());
  const started = await startChatWithPhoto(busyUser, { uploadId: await upload(busyUser.userId), prompt: "check", count: 2 });
  if (!started.ok) throw new Error("The test chat wasn't saved.");
  jobs.push(...started.jobIds);
  await claimJob(busyUser.workspaceId, started.jobIds[0]);
  const busy = standIn();
  const wait = await deleteAccount(busyUser.userId, busy.use);
  report(!wait.ok && wait.reason === "busy" && busy.calls.length === 0, "An ad that is being made stops the delete", wait);
  await Generation.where({ id: started.jobIds[0] }).updateAndCount({ startedAt: new Date(Date.now() - 200_000) });
  const after = await deleteAccount(busyUser.userId, busy.use);
  report(after.ok && (await countRows(busyUser.userId)) === "0,0,0,0,0", "Once it is stuck, it is ended and the delete finishes", after);
}

/** A send and a delete at the same moment, again and again. */
async function checkRace() {
  console.log("Sending while deleting");
  let refused = 0;
  let seen = 0;
  let missed = 0;
  for (let i = 0; i < 20; i++) {
    const member = paidMember(newUser());
    const chatId = randomUUID();
    await db.transaction(async (tx) => {
      const { User, Chat, Asset, Message } = tx.orm.public;
      await User.create({ id: member.userId });
      await Chat.create({ id: chatId, workspaceId: member.workspaceId, title: "check" });
      const id = randomUUID();
      const asset = await Asset.create({ workspaceId: member.workspaceId, chatId, kind: "upload", publicId: `check/${id}`, cloudinaryAssetId: id, width: 1, height: 1, format: "png", bytes: 1 });
      await Message.create({ chatId, position: 1, role: "user", senderId: member.userId, text: "check", photoAssetId: asset.id });
    });
    // The delete stops right after it looked for jobs.
    let jobsSeen = -1;
    const { use } = standIn();
    const stop = { ...use, endPersonalPlan: async () => { jobsSeen = 0; throw new Error("stop"); } };
    const [sent, deleting] = await Promise.all([
      sendPromptToChat(member, { chatId, requestId: randomUUID(), prompt: "check", count: 2 }),
      // A little later each time, so the send wins some and loses some.
      new Promise((resolve) => setTimeout(resolve, i * 40)).then(() => deleteAccount(member.userId, stop)).catch(() => null),
    ]);
    const live = (await findLiveJobs({ workspaceId: member.workspaceId })).length;
    if (!sent.ok && sent.reason === "deleting" && live === 0) refused++;
    // Queued jobs were found and ended, so none is left to make an image.
    else if (sent.ok && live === 0 && (jobsSeen === 0 || deleting)) seen++;
    else missed++;
  }
  report(missed === 0 && refused > 0 && seen > 0, "Each send is refused, or its jobs are found and ended", { refused, seen, missed });
}

async function cleanUp() {
  await destroyFiles(jobs.flatMap(resultFiles));
  for (const id of users) {
    const uploads = await listUploads(id);
    await destroyFiles(uploads.map((publicId) => ({ publicId, type: "authenticated" as const })));
    await sdk.api.delete_folder(`users/${id}`).catch(() => {
      // Most made up users never uploaded anything.
    });
  }
  // Users last: team messages point at them.
  await removeRows([...users, team], users);
}

async function main() {
  try {
    await checkChats();
    await checkAccounts();
    await checkRace();
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\ncheck:deletes passed." : `\ncheck:deletes failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
