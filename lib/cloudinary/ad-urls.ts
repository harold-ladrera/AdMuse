import type { Headline } from "@/lib/headline";
import { FREE_MAX_SIDE } from "@/lib/plans";
import { getCloudinary } from "./client";

/**
 * Signed URLs of a finished ad in each size, with its headline drawn on top.
 * Cloudinary makes them when they are first opened, so nothing new is stored
 * as an asset. The data layer calls these after it has checked the owner.
 */
export type AdImage = { publicId: string; width: number; height: number };
/** original is the stored image as it is, which is also how a stored 16:9 image is shown. */
export type AdCrop = "original" | "1:1" | "4:5";

type Size = { width: number; height: number };

const RATIOS: Record<Exclude<AdCrop, "original">, number> = { "1:1": 1, "4:5": 4 / 5 };
const PREVIEW_WIDTH = 1280;

/** The largest size with the crop's shape that fits in the image, so nothing is enlarged. */
export function cropSize({ width, height }: Size, crop: AdCrop): Size {
  if (crop === "original") return { width, height };
  const ratio = RATIOS[crop];
  return width / height > ratio
    ? { width: Math.round(height * ratio), height }
    : { width, height: Math.round(width / ratio) };
}

/** How large a view really is: the crop's size, and at most 800 px on its long side without HD. */
export function viewSize(image: Size, crop: AdCrop, hd: boolean): Size {
  const { width, height } = cropSize(image, crop);
  const scale = hd ? 1 : Math.min(1, FREE_MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** The last size step without HD, on previews too, or the preview would be the full ad. After the headline, so its text shrinks with the picture. */
const FREE_LIMIT = `c_limit,h_${FREE_MAX_SIDE},w_${FREE_MAX_SIDE}`;

/** Encoded twice, as Cloudinary's docs advise, so no character can end the text or start something new. */
function encodeLayerText(text: string): string {
  const encode = (value: string) =>
    encodeURIComponent(value).replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return encode(encode(text));
}

const GRAVITY = { top: "north", middle: "center", bottom: "south" };

/** The @ has to be encoded, or Cloudinary computes another signature and answers 401. */
const FONT = "Space%20Grotesk%40google";

/** Roughly how wide a word is, in font sizes, rounded up. Cloudinary cuts a word that is wider than its box. */
function wordWidth(word: string): number {
  const charWidth = (char: string) =>
    /[MW@%—…©®™]/.test(char) ? 1 : /[ijl.,'!|]/.test(char) ? 0.35 : /[a-ln-vx-z]/.test(char) ? 0.6 : 0.8;
  return [...word].reduce((sum, char) => sum + charWidth(char), 0);
}

/** White Space Grotesk with a soft shadow, sized for the image it lands on. Long text breaks into lines. */
function headlineLayer({ text, position }: Headline, { width, height }: Size): string[] {
  const short = Math.min(width, height);
  const boxWidth = Math.round(width * 0.86);
  const share = text.length <= 20 ? 0.1 : text.length <= 45 ? 0.08 : 0.065;
  const widest = Math.max(...text.split(" ").map(wordWidth));
  const fontSize = Math.round(Math.min(short * share, (boxWidth * 0.95) / widest));
  const margin = position === "middle" ? 0 : Math.round(short * 0.06);
  return [
    // Without fl_text_no_trim the shadow is cut at the sides.
    `c_fit,co_white,fl_text_no_trim,l_text:${FONT}_${fontSize}_700_center:${encodeLayerText(text)},w_${boxWidth}`,
    `co_black,e_shadow:60,x_0,y_${Math.max(2, Math.round(fontSize * 0.05))}`,
    `fl_layer_apply,g_${GRAVITY[position]},y_${margin}`,
  ];
}

/** Crop first and then the headline, so no size cuts the text. */
function adLayers(ad: AdImage, crop: AdCrop, headline: Headline | null): string[] {
  const size = cropSize(ad, crop);
  return [
    ...(crop === "original" ? [] : [`c_fill,g_auto,h_${size.height},w_${size.width}`]),
    ...(headline ? headlineLayer(headline, size) : []),
  ];
}

function signAdUrl(publicId: string, steps: string[], format?: string): string {
  return getCloudinary().sdk.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    format,
    raw_transformation: steps.join("/"),
  });
}

export function signedAdPreviewUrl(ad: AdImage, crop: AdCrop, headline: Headline | null, hd: boolean): string {
  const limit = hd ? `c_limit,w_${PREVIEW_WIDTH}` : FREE_LIMIT;
  return signAdUrl(ad.publicId, [...adLayers(ad, crop, headline), limit, "q_auto", "f_auto"]);
}

/** The same picture as a PNG file, at full size with HD. Browsers ignore `<a download>` for another site's files. */
export function signedAdDownloadUrl(
  ad: AdImage,
  crop: AdCrop,
  headline: Headline | null,
  fileName: string,
  hd: boolean,
): string {
  const steps = [...adLayers(ad, crop, headline), ...(hd ? [] : [FREE_LIMIT])];
  return signAdUrl(ad.publicId, [...steps, `fl_attachment:${fileName}`], "png");
}

/** "admuse-rose-perfume-v3-4x5", without the extension. Only letters, digits and hyphens have no meaning in a URL. */
export function adFileName(title: string, version: number, size: AdCrop | "16:9"): string {
  const slug = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  return `admuse-${slug || "ad"}-v${version}${size === "original" ? "" : `-${size.replace(":", "x")}`}`;
}
