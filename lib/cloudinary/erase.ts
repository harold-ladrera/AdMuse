/**
 * Deletes files for good. Deleting one that is already gone counts as done, so
 * everything here is safe to repeat after a failure.
 */
import { z } from "zod";
import { getCloudinary, withTimeout } from "./client";
import { resultPublicId } from "./generations";
import { uploadFolder } from "./uploads";

/** `upload` is public. A result stays that way when its job gave up before making it private. */
export type StoredFile = { publicId: string; type: "authenticated" | "upload" };

const AT_ONCE = 10;
const answerSchema = z.object({ result: z.enum(["ok", "not found"]) });

/** Every file a job may have made, whether or not it was ever saved as an Asset. */
export function resultFiles(generationId: string): StoredFile[] {
  const publicId = resultPublicId(generationId);
  return [
    { publicId, type: "authenticated" },
    { publicId, type: "upload" },
  ];
}

async function destroyFile({ publicId, type }: StoredFile): Promise<void> {
  // One at a time through the Upload API, because the bulk delete leaves copies in the CDN's cache.
  const answer: unknown = await withTimeout(
    getCloudinary().sdk.uploader.destroy(publicId, { resource_type: "image", type, invalidate: true }),
    15_000,
  );
  answerSchema.parse(answer);
}

/** Throws at the first file that couldn't be deleted. The ones before it are gone. */
export async function destroyFiles(files: StoredFile[]): Promise<void> {
  for (let start = 0; start < files.length; start += AT_ONCE) {
    await Promise.all(files.slice(start, start + AT_ONCE).map(destroyFile));
  }
}

const pageSchema = z.object({
  resources: z.array(z.object({ public_id: z.string() })),
  next_cursor: z.string().optional(),
});

/** The public ids of every photo a user uploaded, also those that were never sent or are in a team's chat. */
export async function listUploads(userId: string): Promise<string[]> {
  const found: string[] = [];
  let cursor: string | undefined;
  do {
    const answer: unknown = await withTimeout(
      getCloudinary().sdk.api.resources({
        resource_type: "image",
        type: "authenticated",
        prefix: `${uploadFolder(userId)}/`,
        max_results: 500,
        next_cursor: cursor,
      }),
      15_000,
    );
    const page = pageSchema.parse(answer);
    found.push(...page.resources.map((resource) => resource.public_id));
    cursor = page.next_cursor;
  } while (cursor);
  return found;
}
