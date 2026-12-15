/**
 * npm run check:provider -- --yes
 *
 * Makes ONE real image, which costs Image Generation credits, and checks that
 * it ends up private, in the right folder and at the right size. Without
 * --yes it only says so. It removes the test photo and the image afterwards.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { getCloudinary } from "../lib/cloudinary/client";
import { checkGeneration, collectResult, resultPublicId, startGeneration } from "../lib/cloudinary/generations";
import { findUpload, signUpload } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";

const { sdk, cloudName } = getCloudinary();
const user = `user_check_${randomUUID().slice(0, 8)}`;
const generationId = randomUUID();
let failures = 0;

function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${detail})`);
}

async function creditsUsed(): Promise<number> {
  const usage = (await sdk.api.usage()) as { image_generation?: { usage: number; limit: number } };
  return usage.image_generation?.usage ?? NaN;
}

async function getStatus(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  await response.arrayBuffer();
  return response.status;
}

async function check() {
  const before = await creditsUsed();
  const upload = signUpload(user, randomUUID());
  const body = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) body.set(name, value);
  body.set("file", new Blob([readFileSync("public/studio-samples/product-skincare.png")]), "photo.png");
  await fetch(upload.url, { method: "POST", body, signal: AbortSignal.timeout(60_000) });
  const photo = await findUpload(user, upload.uploadId);
  if (!photo) throw new Error("The test photo didn't upload.");

  const startedAt = Date.now();
  const taskId = await startGeneration({
    generationId,
    sourceCloudinaryAssetId: photo.cloudinaryAssetId,
    prompt: "Luxury studio shot: soft light, marble surface, clean shadows.",
    variation: 1,
  });
  report(true, "A private photo can be the source", `task ${taskId.slice(0, 8)}…`);

  let task = await checkGeneration(taskId);
  while (task.state === "working" && Date.now() - startedAt < 180_000) {
    await sleep(2_000);
    task = await checkGeneration(taskId);
  }
  report(task.state === "done", "The task finished", `${JSON.stringify(task)}, ${Math.round((Date.now() - startedAt) / 1000)} s`);
  if (task.state !== "done") return;

  const publicId = resultPublicId(generationId);
  const saved = await sdk.api.resource(publicId, { resource_type: "image", type: "upload" }).catch(() => null);
  const image = await collectResult(generationId);
  report(image !== null, "The image is private after the rename", JSON.stringify(image));
  if (saved) report(saved.asset_id === image?.cloudinaryAssetId, "The rename keeps its asset id", saved.asset_id);
  else console.log("  - It was never public, so the preset's type was respected.");
  report(image?.width === 1024 && image.height === 1280, "The size is right", `${image?.width} × ${image?.height}`);
  const again = await collectResult(generationId);
  report(JSON.stringify(again) === JSON.stringify(image), "Collecting it twice gives the same image", "same");

  const resource = await sdk.api.resource(publicId, { resource_type: "image", type: "authenticated" });
  report(resource.asset_folder === "generations", "It is in the right folder", resource.asset_folder);
  const base = `https://res.cloudinary.com/${cloudName}/image`;
  const status = await getStatus(signedImageUrl(publicId, "large"));
  report(status === 200, "Our signed URL works", status);
  const open = await getStatus(`${base}/upload/${publicId}.png`);
  report(open === 404 || open === 401, "The public URL is refused", open);
  const unsigned = await getStatus(`${base}/authenticated/${publicId}.png`);
  report(unsigned === 401 || unsigned === 404, "The private URL without a signature is refused", unsigned);
  console.log(`  Image Generation credits used: ${before} before, ${await creditsUsed()} after (this can lag).`);
  if (process.argv.includes("--show")) console.log(signedImageUrl(publicId, "large"));
}

async function cleanUp() {
  if (process.argv.includes("--show")) return console.log(`Kept for viewing: ${user}, ${generationId}`);
  await sdk.api.delete_resources_by_prefix(`users/${user}/`, { resource_type: "image", type: "authenticated", invalidate: true });
  await sdk.api.delete_folder(`users/${user}`).catch(() => {});
  for (const type of ["authenticated", "upload"]) {
    await sdk.api.delete_resources([resultPublicId(generationId)], { resource_type: "image", type, invalidate: true });
  }
}

async function main() {
  if (!process.argv.includes("--yes")) {
    console.log("This makes one real image and spends Image Generation credits.\nRun: npm run check:provider -- --yes");
    return;
  }
  try {
    await check();
  } finally {
    await cleanUp();
  }
  console.log(failures === 0 ? "\ncheck:provider passed." : `\ncheck:provider failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
