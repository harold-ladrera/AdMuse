/**
 * npm run check:formats            checks sizes, file names and headline rules, at no cost
 * npm run check:formats -- --yes   also draws real headlines, crops and downloads
 *
 * The real part uploads one sample ad and makes about 20 small derived images
 * (about 0.02 account credits). With --fill it also makes one 16:9 fill (about
 * 0.05). Test files are removed afterwards. --save <folder> keeps copies to look at.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { adFileName, cropSize, signedAdDownloadUrl, signedAdPreviewUrl, type AdCrop, type AdImage } from "../lib/cloudinary/ad-urls";
import { getCloudinary } from "../lib/cloudinary/client";
import { extendToWide } from "../lib/cloudinary/effects";
import { collectResult, resultPublicId } from "../lib/cloudinary/generations";
import { findUpload, signUpload } from "../lib/cloudinary/uploads";
import { canDrawHeadline, tidyHeadline, type Headline } from "../lib/headline";

const { sdk } = getCloudinary();
const user = `user_check_${randomUUID().slice(0, 8)}`;
const saveAt = process.argv.indexOf("--save");
const folder = saveAt > 0 ? process.argv[saveAt + 1] : null;
let failures = 0;

function report(ok: boolean, what: string, detail: unknown) {
  if (!ok) failures++;
  console.log(`  ${ok ? "✓" : "✗"} ${what} (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
}

const LONG = "Wake up glowing with the overnight serum that works as hard as you do every day";

function checkRules() {
  console.log("Rules");
  const sizes: Array<[number, number, AdCrop, string]> = [
    [1024, 1280, "original", "1024x1280"],
    [1024, 1280, "1:1", "1024x1024"],
    [1024, 1280, "4:5", "1024x1280"],
    [1600, 900, "1:1", "900x900"],
    [1600, 900, "4:5", "720x900"],
  ];
  for (const [width, height, crop, expected] of sizes) {
    const size = cropSize({ width, height }, crop);
    report(`${size.width}x${size.height}` === expected, `${width}x${height} as ${crop}`, size);
  }
  const names: Array<[string, string]> = [
    [adFileName("Rosé Perfume, summer/2026", 3, "16:9"), "admuse-rose-perfume-summer-2026-v3-16x9"],
    [adFileName("Glow serum", 1, "original"), "admuse-glow-serum-v1"],
    [adFileName("香水", 2, "4:5"), "admuse-ad-v2-4x5"],
    [adFileName(`${"x".repeat(39)} y`, 1, "1:1"), `admuse-${"x".repeat(39)}-v1-1x1`],
  ];
  for (const [name, expected] of names) report(name === expected, "File name", name);
  for (const text of ["50% off, today/now", "Más café", LONG, "It's $(w) & “new”"]) report(canDrawHeadline(text), "Allowed", text);
  for (const text of ["Glow ✨", "😀", "香水", "Духи", "Ａ", "ok\u200bhidden"]) report(!canDrawHeadline(text), "Refused", text);
  report(tidyHeadline("  Glow\n\t up ") === "Glow up", "Becomes one line", tidyHeadline("  Glow\n\t up "));
}

/** Width and height from a PNG's header. */
const pngSize = (file: Buffer) => `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;

async function get(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  const file = Buffer.from(await response.arrayBuffer());
  return { status: response.status, error: response.headers.get("x-cld-error"), name: response.headers.get("content-disposition"), file };
}

async function checkDrawing(ad: AdImage) {
  console.log("Drawing");
  const plain = await get(signedAdDownloadUrl(ad, "original", null, "plain", true));
  report(plain.status === 200, "Without a headline", plain.error ?? pngSize(plain.file));
  const cases: Array<[string, AdCrop, Headline]> = [
    ["short-top", "original", { text: "Glow all night", position: "top" }],
    ["symbols-middle", "original", { text: "50% off, today/now", position: "middle" }],
    ["variable-bottom", "original", { text: "$(w) %2C l_logo:a_b/x", position: "bottom" }],
    ["accents-square", "1:1", { text: "Más café, ¡ya! €5 “new”", position: "top" }],
    ["long-square", "1:1", { text: LONG, position: "bottom" }],
    ["wide-word", "1:1", { text: "W".repeat(30), position: "top" }],
    ["letters-1", "1:1", { text: "ÀÁÂÃÄÅÆÇÈÉ ÊËÌÍÎÏÐÑÒÓ ÔÕÖØÙÚÛÜÝÞ ßàáâãäåæçè éêëìíîïðñò óôõöøùúûüý þÿ", position: "middle" }],
    ["letters-2", "1:1", { text: "ĀĂĄĆĈĊČĎĐĒ ĔĖĘĚĜĞĠĢĤĦ ĨĪĬĮİĲĴĶĸĹ ĻĽĿŁŃŅŇŉŊŌ ŎŐŒŔŖŘŚŜŞŠ ŢŤŦŨŪŬŮŰŲŴ ŶŸŹŻŽſƠơƯư", position: "middle" }],
    ["letters-3", "1:1", { text: "ẠẢẤẦẨẪẬẮẰẲ ẴẶẸẺẼẾỀỂỄỆ ỈỊỌỎỐỒỔỖỘỚ ỜỞỠỢỤỦỨỪỬỮ ỰỲỴỶỸ ạảấầ", position: "middle" }],
    ["signs", "1:1", { text: "¡¿«»“”‘’„… –—•·°©®™€£¥¢× !#$%&'()*+ ,-./:;<=>? @[]^_`{|}~ \"\\", position: "middle" }],
    ["long-word", "4:5", { text: "Supercalifragilisticexpialidocious", position: "middle" }],
  ];
  for (const [name, crop, headline] of cases) {
    const fileName = adFileName(name, 1, crop);
    const download = await get(signedAdDownloadUrl(ad, crop, headline, fileName, true));
    if (download.status !== 200) {
      report(false, name, `${download.status} ${download.error}`);
      continue;
    }
    const { width, height } = cropSize(ad, crop);
    report(pngSize(download.file) === `${width}x${height}`, `${name} keeps its size`, pngSize(download.file));
    report(download.name?.includes(`${fileName}.png`) === true, `${name} has its file name`, download.name ?? "none");
    if (crop === "original") report(!download.file.equals(plain.file), `${name} draws something`, "different from the plain ad");
    const preview = await get(signedAdPreviewUrl(ad, crop, headline, true));
    report(preview.status === 200, `${name} has a preview`, preview.error ?? preview.status);
    if (folder) writeFileSync(join(folder, `${name}.png`), download.file);
  }
  const url = signedAdPreviewUrl(ad, "original", { text: "Glow", position: "top" }, true);
  for (const [what, bad] of [["unsigned", url.replace(/s--[^/]+--\//, "")], ["altered", url.replace(":Glow", ":Free")]]) {
    const { status } = await get(bad);
    report(bad !== url && (status === 401 || status === 404), `An ${what} URL is refused`, status);
  }
}

async function checkFill(source: AdImage & { format: string }) {
  console.log("16 by 9");
  const generationId = randomUUID();
  try {
    const startedAt = Date.now();
    await extendToWide({ generationId, source });
    const image = await collectResult(generationId);
    report(image !== null, "The fill is stored", `${Math.round((Date.now() - startedAt) / 1000)} s`);
    if (!image) return;
    const expected = `${Math.round((source.height * 16) / 9)}x${source.height}`;
    report(`${image.width}x${image.height}` === expected, "It is 16 by 9", `${image.width}x${image.height}, ${image.bytes} bytes`);
    const { asset_folder } = await sdk.api.resource(image.publicId, { resource_type: "image", type: "authenticated" });
    report(asset_folder === "generations", "It is private and in the right folder", asset_folder);
    const copy = await sdk.api.resource(image.publicId, { resource_type: "image", type: "upload" }).then(() => "found", () => "none");
    report(copy === "none", "It has no public copy", copy);
    const headline: Headline = { text: "Glow all night", position: "top" };
    const download = await get(signedAdDownloadUrl(image, "original", headline, adFileName("fill", 1, "16:9"), true));
    report(download.status === 200, "It takes a headline", download.error ?? pngSize(download.file));
    if (folder) writeFileSync(join(folder, "fill.png"), download.file);
  } finally {
    await sdk.api.delete_resources([resultPublicId(generationId)], { resource_type: "image", type: "authenticated", invalidate: true });
  }
}

async function main() {
  checkRules();
  if (process.argv.includes("--yes")) {
    try {
      const upload = signUpload(user, randomUUID());
      const body = new FormData();
      for (const [name, value] of Object.entries(upload.fields)) body.set(name, value);
      body.set("file", new Blob([readFileSync("public/studio-samples/ad-perfume.png")]), "ad.png");
      await fetch(upload.url, { method: "POST", body, signal: AbortSignal.timeout(60_000) });
      const ad = await findUpload(user, upload.uploadId);
      if (!ad) throw new Error("The test ad didn't upload.");
      await checkDrawing(ad);
      if (process.argv.includes("--fill")) await checkFill(ad);
    } finally {
      await sdk.api.delete_resources_by_prefix(`users/${user}/`, { resource_type: "image", type: "authenticated", invalidate: true });
      await sdk.api.delete_folder(`users/${user}`).catch(() => {});
    }
  } else console.log("Drawing costs about 0.02 account credits.\nRun: npm run check:formats -- --yes");
  console.log(failures === 0 ? "\ncheck:formats passed." : `\ncheck:formats failed: ${failures} problem(s).`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
