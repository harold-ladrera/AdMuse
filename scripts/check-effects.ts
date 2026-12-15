/**
 * npm run check:effects            checks how the user's words are cleaned, at no cost
 * npm run check:effects -- --yes   also makes one background and two removals
 *
 * The real calls cost about 0.33 account credits. They check that the result is
 * private, in the right folder and the source's size. Test files are removed
 * afterwards, unless --show is given.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getCloudinary } from "../lib/cloudinary/client";
import { applyEffect, cleanEffectText, isSameImage, type Effect } from "../lib/cloudinary/effects";
import { collectResult, resultPublicId } from "../lib/cloudinary/generations";
import { findUpload, signUpload } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";

const { sdk, cloudName } = getCloudinary();
const user = `user_check_${randomUUID().slice(0, 8)}`;
const made: string[] = [];
let failures = 0;

function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${detail})`);
}

function checkCleaning() {
  console.log("Cleaning the user's words");
  const cases: Array<[string, string]> = [
    ["the flowers", "the flowers"],
    ["x/l_authenticated:users:abc", "x l authenticated users abc"],
    ["a,b;c:d(e)", "a b c d e"],
    ["%2Fl_logo", "2Fl logo"],
    ["$v_1!{x}|y", "v 1 x y"],
    ["it's a half-full cup.", "it's a half-full cup."],
    ["mesa de mármol\ny café", "mesa de mármol y café"],
    ["大理石のテーブル", "大理石のテーブル"],
    ["🌸🌸", ""],
    ["--..", ""],
  ];
  for (const [text, expected] of cases) report(cleanEffectText(text) === expected, JSON.stringify(text), JSON.stringify(cleanEffectText(text)));
}

async function getStatus(url: string): Promise<number> {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  await response.arrayBuffer();
  return response.status;
}

async function tryEffect(effect: Effect, prompt: string, source: { publicId: string; format: string; width: number; height: number }) {
  const generationId = randomUUID();
  made.push(generationId);
  const startedAt = Date.now();
  let answer = "made";
  try {
    await applyEffect({ generationId, effect, source, prompt });
  } catch (error) {
    const why = error && typeof error === "object" && "why" in error ? `why: ${error.why}` : "unknown";
    answer = `${why}, ${error instanceof Error ? error.message : JSON.stringify(error)}`;
  }
  console.log(`  - ${effect} "${prompt}": ${answer}, ${Math.round((Date.now() - startedAt) / 1000)} s`);
  const image = await collectResult(generationId);
  if (image && process.argv.includes("--show")) console.log(`    ${signedImageUrl(image.publicId, "large")}`);
  return { generationId, image };
}

async function checkEffects() {
  console.log("Real effects");
  const upload = signUpload(user, randomUUID());
  const body = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) body.set(name, value);
  body.set("file", new Blob([readFileSync("public/studio-samples/ad-perfume.png")]), "ad.png");
  await fetch(upload.url, { method: "POST", body, signal: AbortSignal.timeout(60_000) });
  const source = await findUpload(user, upload.uploadId);
  if (!source) throw new Error("The test ad didn't upload.");
  if (process.argv.includes("--show")) console.log(`  source: ${signedImageUrl(source.publicId, "large")}`);

  const { generationId, image } = await tryEffect("background", "a marble table in soft morning light", source);
  report(image !== null, "Background makes an image from a private ad", JSON.stringify(image));
  if (image) {
    report(image.width === source.width && image.height === source.height, "It has the source's size", `${image.width} × ${image.height}`);
    const publicId = resultPublicId(generationId);
    const resource = await sdk.api.resource(publicId, { resource_type: "image", type: "authenticated" });
    report(resource.asset_folder === "generations", "It is in the right folder", resource.asset_folder);
    const signed = await getStatus(signedImageUrl(publicId, "large"));
    report(signed === 200, "Our signed URL works", signed);
    for (const type of ["upload", "authenticated"]) {
      const status = await getStatus(`https://res.cloudinary.com/${cloudName}/image/${type}/${publicId}.png`);
      report(status === 401 || status === 404, `An unsigned ${type} URL is refused`, status);
    }
  }
  const removed = await tryEffect("remove", "the flowers", source);
  report(removed.image !== null && !(await isSameImage(source.publicId, removed.image.publicId)), "Remove changes the ad", "changed");
  // Cloudinary gives the same picture back, with no error.
  const absent = await tryEffect("remove", "the submarine", source);
  report(absent.image !== null && (await isSameImage(source.publicId, absent.image.publicId)), "Removing what isn't there is noticed", "same pixels");
}

async function cleanUp() {
  if (process.argv.includes("--show")) return console.log(`Kept for viewing: ${user}, ${made.join(", ")}`);
  await sdk.api.delete_resources_by_prefix(`users/${user}/`, { resource_type: "image", type: "authenticated", invalidate: true });
  await sdk.api.delete_folder(`users/${user}`).catch(() => {});
  if (made.length > 0) {
    await sdk.api.delete_resources(made.map(resultPublicId), { resource_type: "image", type: "authenticated", invalidate: true });
  }
}

async function main() {
  checkCleaning();
  if (process.argv.includes("--yes")) {
    try {
      await checkEffects();
    } finally {
      await cleanUp();
    }
  } else {
    console.log("The real effects cost about 0.33 account credits.\nRun: npm run check:effects -- --yes");
  }
  console.log(failures === 0 ? "\ncheck:effects passed." : `\ncheck:effects failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
