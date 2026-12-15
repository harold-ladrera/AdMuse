/**
 * Makes one image per job: claim, start, check every 2 s, save. It runs in
 * after(), once the transaction that queued the jobs has committed. If the
 * server stops, lib/jobs/recover.ts finishes the job.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { startJob } from "@/lib/actions/start";
import { isSameImage } from "@/lib/cloudinary/effects";
import { checkGeneration, collectResult, StartRefused, type RefusedWhy } from "@/lib/cloudinary/generations";
import { claimJob, completeJob, failJob, findRemoveSource, saveTaskId, type FailureCode } from "@/lib/data/generations";
import type { WorkspaceId } from "@/lib/workspace";

/** After this a job is given up. An image that comes later stays unseen. */
export const DEADLINE_MS = 90_000;
const CHECK_EVERY_MS = 2_000;
/** Looking for an image uses the Admin API, which has an hourly limit. */
const LOOK_EVERY_MS = 10_000;

const FAILURE_CODES: Record<RefusedWhy, FailureCode> = {
  refused: "provider_refused",
  failed: "provider_unavailable",
};

/** Runs jobs side by side. One failing never stops the others. */
export async function runJobs(workspaceId: WorkspaceId, ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) =>
      runJob(workspaceId, id).catch((error: unknown) => {
        // The job stays as it is, and recovery ends it.
        console.error(`Generation ${id} stopped early.`, error);
      }),
    ),
  );
}

async function runJob(workspaceId: WorkspaceId, id: string): Promise<void> {
  const job = await claimJob(workspaceId, id);
  if (!job) return;
  const deadline = Date.now() + DEADLINE_MS;

  let taskId: string | null = null;
  try {
    taskId = await startJob(id, job);
    // An effect answers when its image is stored. If this look fails, the loop looks again.
    if (!taskId && (await finishWithImage(workspaceId, id))) return;
  } catch (error) {
    if (error instanceof StartRefused) {
      console.error(`Cloudinary refused generation ${id}.`, error.message);
      await failJob(workspaceId, id, "running", FAILURE_CODES[error.why]);
      return;
    }
    // It may have started or even be done. Never send it again, only look for its image.
    console.error(`Generation ${id} gave no clear answer.`, error);
  }
  if (taskId) await saveTaskId(workspaceId, id, taskId);

  while (Date.now() < deadline) {
    await sleep(taskId ? CHECK_EVERY_MS : LOOK_EVERY_MS);
    try {
      if (taskId) {
        const task = await checkGeneration(taskId);
        if (task.state === "working") continue;
        if (task.state === "failed") {
          console.error(`Generation ${id} failed: ${task.why}.`, task.detail);
          await failJob(workspaceId, id, "running", task.why === "refused" ? "provider_refused" : "provider_unavailable");
          return;
        }
      }
      if (await finishWithImage(workspaceId, id)) return;
    } catch (error) {
      // Checking and collecting are safe to repeat.
      console.warn(`Couldn't check generation ${id}, trying again.`, error);
    }
  }
  // One last look, then give up.
  if (!(await finishWithImage(workspaceId, id))) await failJob(workspaceId, id, "running", "timed_out");
}

/** True when Remove gave the ad back as it was. When we can't compare, the image counts as changed. */
async function removedNothing(workspaceId: WorkspaceId, id: string, resultPublicId: string): Promise<boolean> {
  const sourcePublicId = await findRemoveSource(workspaceId, id);
  if (!sourcePublicId) return false;
  return isSameImage(sourcePublicId, resultPublicId).catch((error: unknown) => {
    console.warn(`Couldn't compare generation ${id} with its source.`, error);
    return false;
  });
}

/** Ends the job if Cloudinary has its image: saved as a version, or failed when Remove found nothing. */
export async function finishWithImage(workspaceId: WorkspaceId, id: string): Promise<boolean> {
  const image = await collectResult(id);
  if (!image) return false;
  if (await removedNothing(workspaceId, id, image.publicId)) await failJob(workspaceId, id, "running", "not_found");
  else await completeJob(workspaceId, id, image);
  return true;
}
