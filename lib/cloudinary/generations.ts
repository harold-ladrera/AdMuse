import { z } from "zod";
import { getCloudinary, withTimeout } from "./client";

/**
 * Cloudinary's Image Generation API: start a task, check it, find its image and
 * make the image private. Only lib/jobs/ calls these. The SDK has no method
 * for this API, so it is fetch with a timeout.
 */
const MODEL = "gpt-image-2.5-flare-edit";
/** 4 by 5, like the preview frame. */
const SIZE = { width: 1024, height: 1280 };

/** Made by `npm run setup:cloudinary`. Without it, the account's default preset could overwrite files. */
export const RESULTS_PRESET = "admuse_results";
export const RESULTS_FOLDER = "generations";

/** Known before the work starts, so a retry or a recovery finds what already exists. */
export function resultPublicId(generationId: string): string {
  return `${RESULTS_FOLDER}/${generationId}`;
}

/** What the user asked for, inside the rules every ad follows. */
function buildPrompt(prompt: string, variation: number): string {
  return [
    "Create one finished, professional product ad from the product in the reference image [1].",
    "Keep the product exactly as it is in the photo: same shape, label, text, logo and colors.",
    "Don't add other brands, prices or claims.",
    variation > 1 ? "Use a clearly different composition and camera angle from the most obvious one." : "",
    `The ad should follow this description: ${prompt}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** The prompt was refused, or the fault is ours or the account's. */
export type RefusedWhy = "refused" | "failed";

/** Cloudinary answered and said no, so nothing was started. */
export class StartRefused extends Error {
  readonly why: RefusedWhy;
  constructor(message: string, why?: RefusedWhy) {
    super(message);
    this.why = why ?? (isPromptRefusal(message) ? "refused" : "failed");
  }
}

/** The MG_007xx codes are the content check and the model saying no, except two about the reference image. */
function isPromptRefusal(text: string): boolean {
  return /MG_007\d\d|content policy/i.test(text) && !/MG_0070[46]/.test(text);
}

async function callApi(path: string, init: { method: "GET" | "POST"; body?: unknown; timeoutMs: number }) {
  const { cloudName, apiKey, apiSecret } = getCloudinary();
  const response = await fetch(`https://api.cloudinary.com/v2/generate/${cloudName}/${path}`, {
    method: init.method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(init.timeoutMs),
    cache: "no-store",
  });
  const json: unknown = await response.json().catch(() => null);
  return { status: response.status, json };
}

const errorSchema = z.object({ error: z.object({ code: z.string().optional(), message: z.string().optional() }) });

function describeError(status: number, json: unknown): string {
  const parsed = errorSchema.safeParse(json);
  return parsed.success ? `${status} ${parsed.data.error.code ?? ""} ${parsed.data.error.message ?? ""}`.trim() : String(status);
}

const startedSchema = z.object({ data: z.object({ task_id: z.string().min(1) }) });

/** One change to a finished ad, with everything else held still. */
function buildEditPrompt(prompt: string): string {
  return [
    "Edit the finished product ad in the reference image [1].",
    "Change only what is asked below. Keep everything else the same: layout, framing, lighting, background and text.",
    "Keep the product exactly as it is: same shape, label, text, logo and colors, unless the change asks for it.",
    "Don't add other brands, prices or claims.",
    `The change: ${prompt}`,
  ].join("\n");
}

/** GPT Image wants sizes in steps of 16. Our own ads already are. */
const toStep = (pixels: number) => Math.min(4096, Math.max(64, Math.round(pixels / 16) * 16));

type Size = { width: number; height: number };
type StartInput = { generationId: string; sourceCloudinaryAssetId: string; prompt: string };

/** A new ad from a product photo. */
export function startGeneration({ variation, ...input }: StartInput & { variation: number }): Promise<string> {
  return startTask({ ...input, prompt: buildPrompt(input.prompt, variation) }, SIZE);
}

/** A changed copy of a finished ad, at the ad's own size. */
export function startEdit({ size, ...input }: StartInput & { size: Size }): Promise<string> {
  const steps = { width: toStep(size.width), height: toStep(size.height) };
  return startTask({ ...input, prompt: buildEditPrompt(input.prompt) }, steps);
}

/**
 * Starts one image. Never send the same job twice: Cloudinary would make and
 * bill it again. Throws StartRefused when nothing was started, and any other
 * error when we can't know.
 */
async function startTask(input: StartInput, size: Size): Promise<string> {
  const { status, json } = await callApi("image_to_image", {
    method: "POST",
    timeoutMs: 30_000,
    body: {
      prompt: input.prompt,
      model: { id: MODEL },
      reference_images: [{ source_type: "managed_asset", asset_id: input.sourceCloudinaryAssetId }],
      image_size: size,
      format: "png",
      async: true,
      target: {
        target_type: "managed_asset",
        public_id: resultPublicId(input.generationId),
        upload_preset: RESULTS_PRESET,
      },
    },
  });
  if (status >= 400 && status < 500) throw new StartRefused(describeError(status, json));
  if (status >= 500) throw new Error(`Cloudinary couldn't confirm a start: ${describeError(status, json)}`);
  return startedSchema.parse(json).data.task_id;
}

const taskSchema = z.object({
  data: z.object({
    status: z.enum(["pending", "processing", "completed", "failed"]),
    result: z
      .object({ assets: z.array(z.object({ storage: z.object({ storage_type: z.string() }) })) })
      .nullish(),
  }),
});

export type TaskState =
  | { state: "working" | "done" }
  /** refused: the model or its content check said no. unsaved: the image is only temporary. */
  | { state: "failed"; why: "refused" | "failed" | "unsaved"; detail: string };

/** Asks how a task is going. Safe to repeat. Throws when Cloudinary can't answer. */
export async function checkGeneration(taskId: string): Promise<TaskState> {
  const { status, json } = await callApi(`tasks/${encodeURIComponent(taskId)}`, { method: "GET", timeoutMs: 10_000 });
  if (status !== 200) throw new Error(`Cloudinary couldn't check a task: ${describeError(status, json)}`);
  const { data } = taskSchema.parse(json);
  if (data.status === "failed") {
    // The docs don't say what a failed task contains, so look for the content check's codes.
    const detail = JSON.stringify(json).slice(0, 500);
    return { state: "failed", why: isPromptRefusal(detail) ? "refused" : "failed", detail };
  }
  if (data.status !== "completed") return { state: "working" };
  // A key that can't upload gets a temporary image instead of a saved one.
  const saved = data.result?.assets[0]?.storage.storage_type === "managed_asset";
  return saved ? { state: "done" } : { state: "failed", why: "unsaved", detail: "The image wasn't saved to the account." };
}

const resultSchema = z.object({
  public_id: z.string(),
  asset_id: z.string().min(1),
  resource_type: z.literal("image"),
  type: z.literal("authenticated"),
  asset_folder: z.string().optional(),
  format: z.string().min(1),
  bytes: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

/** The image columns of an Asset row, as Cloudinary reports them. */
export type ResultImage = {
  publicId: string;
  cloudinaryAssetId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
};

function isNotFound(error: unknown): boolean {
  // api.resource rejects with { error: { http_code } }, and uploader.rename with { http_code }.
  const notFound = z.object({ http_code: z.literal(404) });
  return z.union([notFound, z.object({ error: notFound })]).safeParse(error).success;
}

/** The API ignores the preset's folder too. Only the Media Library's order depends on it, so a failure is just logged. */
async function moveToFolder(publicId: string): Promise<void> {
  // The SDK's types don't know asset_folder here.
  const options = { resource_type: "image", type: "authenticated", asset_folder: RESULTS_FOLDER } as object;
  try {
    await withTimeout(getCloudinary().sdk.api.update(publicId, options), 10_000);
  } catch (error) {
    console.warn(`Couldn't move ${publicId} to its folder.`, error);
  }
}

async function findPrivate(publicId: string): Promise<ResultImage | null> {
  try {
    const resource: unknown = await withTimeout(
      getCloudinary().sdk.api.resource(publicId, { resource_type: "image", type: "authenticated" }),
      10_000,
    );
    const { asset_id, asset_folder, width, height, format, bytes } = resultSchema.parse(resource);
    if (asset_folder !== RESULTS_FOLDER) await moveToFolder(publicId);
    return { publicId, cloudinaryAssetId: asset_id, width, height, format, bytes };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/**
 * Finds a job's image and makes it private, or returns null when there is none.
 * The API always saves a public image, whatever the preset says. It looks for
 * the private one first, so it is safe to repeat after a crash.
 */
export async function collectResult(generationId: string): Promise<ResultImage | null> {
  const publicId = resultPublicId(generationId);
  const existing = await findPrivate(publicId);
  if (existing) return existing;
  try {
    await withTimeout(
      getCloudinary().sdk.uploader.rename(publicId, publicId, {
        resource_type: "image",
        type: "upload",
        to_type: "authenticated",
        overwrite: false,
        invalidate: true,
      }),
      15_000,
    );
  } catch (error) {
    if (!isNotFound(error)) throw error;
    // Not there as a public image. Another worker may have just renamed it.
  }
  return findPrivate(publicId);
}
