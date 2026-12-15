/**
 * npm run check:uploads
 *
 * Proves, against the real Cloudinary account and database, that photos are
 * private: unsigned, changed, expired and other users' requests are refused,
 * and a chat is only saved with the caller's own photo. It makes no ads, uses
 * two made up users, and removes only what it created.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { getCloudinary } from "../lib/cloudinary/client";
import { findUpload, signUpload, uploadPublicId, type SignedUpload } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";
import { startChatWithPhoto } from "../lib/data/chats";
import { toCaller } from "../lib/workspace";
import { db } from "../prisma/db";

const run = randomUUID().slice(0, 8);
const userA = `user_check_${run}_a`;
const userB = `user_check_${run}_b`;
const team = `org_check_${run}`;
const personalA = toCaller(userA, null);
const personalB = toCaller(userB, null);
const { sdk, cloudName } = getCloudinary();
const delivery = `https://res.cloudinary.com/${cloudName}/image`;

const photo = readFileSync("public/studio-samples/product-skincare.png");
const otherPhoto = readFileSync("public/studio-samples/var-2.png");
const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

let failures = 0;
function report(ok: boolean, what: string, detail: string) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${detail})`);
}

async function getStatus(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  await response.arrayBuffer();
  return response.status;
}

async function expectRefused(what: string, url: string) {
  const status = await getStatus(url);
  report(status === 401 || status === 403 || status === 404, what, String(status));
}

/** Posts a file the way the browser does. */
async function post(upload: SignedUpload, file: Uint8Array, changes: Record<string, string | null> = {}): Promise<number> {
  const body = new FormData();
  for (const [name, value] of Object.entries({ ...upload.fields, ...changes })) {
    if (value !== null) body.set(name, value);
  }
  body.set("file", new Blob([new Uint8Array(file)]), "photo.png");
  const response = await fetch(upload.url, { method: "POST", body, signal: AbortSignal.timeout(60_000) });
  await response.arrayBuffer();
  return response.status;
}

/** Refused means a 4xx answer and no file under the caller's own id. */
async function expectUploadRefused(what: string, file: Uint8Array, changes: Record<string, string | null>, signedAt?: Date) {
  const upload = signUpload(userA, randomUUID(), signedAt);
  const status = await post(upload, file, changes);
  const saved = await findUpload(userA, upload.uploadId);
  report(status >= 400 && status < 500 && !saved, what, String(status));
}

async function countChats(workspaceId: string): Promise<number> {
  return (await db.orm.public.Chat.where({ workspaceId }).select("id").all()).length;
}

async function check() {
  const uploadA = signUpload(userA, randomUUID());
  const uploadB = signUpload(userB, randomUUID());
  const photoA = uploadPublicId(userA, uploadA.uploadId);
  const photoB = uploadPublicId(userB, uploadB.uploadId);

  console.log("Uploading");
  const uploaded = [await post(uploadA, photo), await post(uploadB, photo)];
  report(uploaded.every((status) => status === 200), "Each user can upload with our signature", uploaded.join(", "));
  await expectUploadRefused("No signature is refused", photo, { signature: null });
  await expectUploadRefused("Another user's folder is refused", photo, { public_id: uploadPublicId(userB, randomUUID()) });
  await expectUploadRefused("Making the photo public is refused", photo, { type: "upload" });
  await expectUploadRefused("Turning overwrite on is refused", photo, { overwrite: "true" });
  await expectUploadRefused("A two hour old signature is refused", photo, {}, new Date(Date.now() - 2 * 60 * 60 * 1000));
  await expectUploadRefused("A GIF named .png is refused", gif, {});

  const before = await findUpload(userA, uploadA.uploadId);
  await post(uploadA, otherPhoto);
  const after = await findUpload(userA, uploadA.uploadId);
  report(
    before !== null && JSON.stringify(before) === JSON.stringify(after),
    "Using a signature twice leaves the photo unchanged",
    `${before?.bytes} bytes, then ${after?.bytes}`,
  );

  console.log("Reading");
  const signed = signedImageUrl(photoA, "thumb");
  const signature = /s--[^/]+--/.exec(signed)![0];
  const status = await getStatus(signed);
  report(status === 200, "Our signed URL works", String(status));
  await expectRefused("The same URL without its signature is refused", signed.replace(`${signature}/`, ""));
  await expectRefused("The original without a signature is refused", `${delivery}/authenticated/${photoA}.png`);
  await expectRefused("A made up signature is refused", signed.replace(signature, "s--AAAAAAAA--"));
  await expectRefused("A changed size is refused", signed.replace("w_320", "w_321"));
  await expectRefused("The photo isn't public", `${delivery}/upload/${photoA}.png`);
  await expectRefused("One user's signature on another user's photo is refused", signed.replace(photoA, photoB));

  console.log("Saving a chat");
  const prompt = "check:uploads";
  const stolen = await startChatWithPhoto(personalB, { uploadId: uploadA.uploadId, prompt });
  const missing = await startChatWithPhoto(personalB, { uploadId: randomUUID(), prompt });
  report(
    !stolen.ok && stolen.reason === "photo" && JSON.stringify(stolen) === JSON.stringify(missing),
    "Another user's photo looks the same as a missing one",
    JSON.stringify(stolen),
  );
  const chatsB = await countChats(userB);
  const rowB = await db.orm.public.User.first({ id: userB });
  report(chatsB === 0 && !rowB, "Nothing is saved for that user", `${chatsB} chats`);

  const twice = await Promise.all([
    startChatWithPhoto(personalA, { uploadId: uploadA.uploadId, prompt }),
    startChatWithPhoto(personalA, { uploadId: uploadA.uploadId, prompt }),
  ]);
  const chatsA = await countChats(userA);
  report(
    twice[0].ok && twice[1].ok && twice[0].chatId === twice[1].chatId && chatsA === 1,
    "The same photo sent twice at once makes one chat",
    `${chatsA} chat`,
  );

  console.log("Teams");
  const moved = await startChatWithPhoto(toCaller(userA, team), { uploadId: uploadA.uploadId, prompt });
  report(JSON.stringify(moved) === JSON.stringify(missing), "A photo used in Personal can't be used again in a team", JSON.stringify(moved));
  const uploadT = signUpload(userA, randomUUID());
  await post(uploadT, photo);
  const taken = await startChatWithPhoto(toCaller(userB, team), { uploadId: uploadT.uploadId, prompt });
  report(JSON.stringify(taken) === JSON.stringify(missing), "A teammate can't use your upload before you do", JSON.stringify(taken));
  const inTeam = await startChatWithPhoto(toCaller(userA, team), { uploadId: uploadT.uploadId, prompt });
  const counts = [await countChats(team), await countChats(userA), await countChats(userB)];
  report(inTeam.ok && counts.join() === "1,1,0", "With a team open, the chat is saved in the team", `${counts[0]} in the team, ${counts[1]} in Personal`);

  console.log("Account settings (Cloudinary Console, Settings, Security)");
  const listed = await sdk.api.resources({ resource_type: "image", type: "upload", max_results: 1 });
  const sample = z.object({ resources: z.array(z.object({ public_id: z.string() })).min(1) }).parse(listed).resources[0];
  // A new size each time, because a size that already exists is always delivered.
  const transformation = `c_limit,w_${100 + Math.floor(Math.random() * 800)}/e_hue:33`;
  await expectRefused(
    "Strict transformations: an unsigned new size is refused",
    `${delivery}/upload/${transformation}/${encodeURI(sample.public_id)}`,
  );
  // While the setting is off, that request made a new version of the sample.
  await sdk.api.delete_derived_by_transformation([sample.public_id], [transformation], { resource_type: "image", type: "upload" });
  await expectRefused("Fetched URLs: an unsigned one is refused", `${delivery}/fetch/${FETCHED}`);
}

const FETCHED = `https://res.cloudinary.com/demo/image/upload/sample.jpg?check=${run}`;

/** Removes only what this run made. */
async function cleanUp() {
  for (const workspaceId of [userA, userB, team]) await db.orm.public.Chat.where({ workspaceId }).deleteAll();
  for (const id of [userA, userB]) {
    await db.orm.public.UsagePeriod.where({ userId: id }).deleteAll();
    await db.orm.public.User.where({ id }).deleteAll();
    await sdk.api.delete_resources_by_prefix(`users/${id}/`, { resource_type: "image", type: "authenticated", invalidate: true });
    await sdk.api.delete_folder(`users/${id}`).catch((error: unknown) => {
      // The folder isn't there when no upload got that far.
      console.warn(`Couldn't delete the test folder of ${id}.`, JSON.stringify(error));
    });
  }
  await sdk.uploader.destroy(FETCHED, { resource_type: "image", type: "fetch" });
}

async function main() {
  try {
    await check();
  } finally {
    await cleanUp();
    await db.close();
  }
  console.log(failures === 0 ? "\ncheck:uploads passed." : `\ncheck:uploads failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
