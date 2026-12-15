import { z } from "zod";
import { getCloudinary, withTimeout } from "./client";
import { RESULTS_FOLDER, resultPublicId, StartRefused } from "./generations";
import { signedOriginalUrl, signedPixelsUrl } from "./urls";

/**
 * Cloudinary's generative effects, for Background and Remove. Each call uploads
 * the source ad again with the effect applied before it is stored, so the
 * result is its own private image from the start. Only lib/actions/ calls these.
 */
const EFFECTS = {
  background: (text: string) => `gen_background_replace:prompt_${text}`,
  // Without multiple_true it removes only one of "the flowers".
  remove: (text: string) => `gen_remove:prompt_${text};multiple_true`,
};

export type Effect = keyof typeof EFFECTS;

/** Longer than the effects took when measured, and shorter than a job's deadline. */
const EFFECT_TIMEOUT_MS = 75_000;

/**
 * The user's words, safe inside a transformation. There, characters such as
 * / , ; : _ ( ) $ and % have a meaning, and could add a layer with somebody
 * else's image. Only letters, digits, spaces and . ' - stay. Empty when nothing is left.
 */
export function cleanEffectText(text: string): string {
  const cleaned = text
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N} .'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(cleaned) ? cleaned : "";
}

const errorSchema = z.object({ message: z.string(), http_code: z.number() });

/** Turns Cloudinary's error into StartRefused when it said no, and leaves it alone when we can't know. */
function readError(error: unknown): unknown {
  const parsed = errorSchema.safeParse(error);
  if (!parsed.success) return error;
  const { http_code: code } = parsed.data;
  // Cloudinary repeats our signed URL, which opens a private image. Keep it out of the logs.
  const message = parsed.data.message.replace(/https?:\/\/\S+/g, "(url)");
  // 420 can mean "still working on it", and 499 is the SDK's own timeout.
  const unknown = code < 400 || code >= 500 || code === 499 || (code === 420 && !/rate/i.test(message));
  if (unknown) return new Error(`Cloudinary couldn't confirm an effect: ${code} ${message}`);
  return new StartRefused(`${code} ${message}`);
}

type EffectInput = {
  generationId: string;
  effect: Effect;
  source: { publicId: string; format: string };
  prompt: string;
};

/**
 * Makes one image and waits for it. Never send the same job twice: it may bill
 * again. Throws StartRefused when Cloudinary said no, and any other error when
 * the image may still appear.
 */
export async function applyEffect({ generationId, effect, source, prompt }: EffectInput): Promise<void> {
  const text = cleanEffectText(prompt);
  if (!text) throw new StartRefused("The prompt has no words.", "refused");
  // The SDK's types don't know asset_folder here.
  const options = {
    resource_type: "image",
    type: "authenticated",
    public_id: resultPublicId(generationId),
    asset_folder: RESULTS_FOLDER,
    overwrite: false,
    format: "png",
    transformation: [{ effect: EFFECTS[effect](text) }],
    // Over our own limit, so ours decides.
    timeout: EFFECT_TIMEOUT_MS + 5_000,
  } as const;
  try {
    const upload = getCloudinary().sdk.uploader.upload(signedOriginalUrl(source.publicId, source.format), options);
    await withTimeout(upload, EFFECT_TIMEOUT_MS);
  } catch (error) {
    throw readError(error);
  }
}

/** The pixels of a stored image. BMP isn't compressed, and byte 10 says where its pixels start, after the header. */
async function readPixels(publicId: string): Promise<Buffer> {
  const response = await fetch(signedPixelsUrl(publicId), { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  const file = Buffer.from(await response.arrayBuffer());
  if (!response.ok || file.toString("latin1", 0, 2) !== "BM") throw new Error(`Couldn't read ${publicId}: ${response.status}`);
  return file.subarray(file.readUInt32LE(10));
}

/**
 * True when two images have the same pixels. Remove gives the ad back as it was
 * when the thing isn't there, and no error, so this is the only way to know.
 */
export async function isSameImage(publicIdA: string, publicIdB: string): Promise<boolean> {
  const [a, b] = await Promise.all([readPixels(publicIdA), readPixels(publicIdB)]);
  return a.equals(b);
}
