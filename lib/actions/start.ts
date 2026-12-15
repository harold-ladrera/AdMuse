/** Maps each job to its provider call. Only lib/jobs/ and the server actions import this. */
import { applyEffect, cleanEffectText, extendToWide } from "@/lib/cloudinary/effects";
import { startEdit, startGeneration } from "@/lib/cloudinary/generations";
import type { ClaimedJob } from "@/lib/data/generations";
import type { EditAction } from "./edits";

/** True when the provider can use these words. The effects need at least one letter or digit. */
export function isUsablePrompt(action: EditAction, prompt: string): boolean {
  return action === "edit" || cleanEffectText(prompt) !== "";
}

/**
 * Starts a job's work, once. Returns a task id to check, or null when the
 * image is already made. Throws StartRefused when nothing was started.
 */
export async function startJob(generationId: string, job: ClaimedJob): Promise<string | null> {
  const { action, prompt, source } = job;
  switch (action) {
    case "generate":
      return startGeneration({
        generationId,
        sourceCloudinaryAssetId: source.cloudinaryAssetId,
        prompt,
        variation: job.variation,
      });
    case "edit":
      return startEdit({
        generationId,
        sourceCloudinaryAssetId: source.cloudinaryAssetId,
        prompt,
        size: { width: source.width, height: source.height },
      });
    case "background":
    case "remove":
      await applyEffect({ generationId, effect: action, source, prompt });
      return null;
    case "fill":
      await extendToWide({ generationId, source });
      return null;
  }
}
