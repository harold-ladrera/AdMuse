/**
 * Makes one image per job: claim, start, check every 2 s, save. It runs in
 * after(), once the transaction that queued the jobs has committed. If the
 * server stops, lib/jobs/recover.ts finishes the job.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { checkGeneration, collectResult, startGeneration, StartRefused, type RefusedWhy } from "@/lib/cloudinary/generations";
import { claimJob, completeJob, failJob, saveTaskId, type FailureCode } from "@/lib/data/generations";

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
export async function runJobs(userId: string, ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) =>
      runJob(userId, id).catch((error: unknown) => {
        // The job stays as it is, and recovery ends it.
        console.error(`Generation ${id} stopped early.`, error);
      }),
    ),
  );
}

async function runJob(userId: string, id: string): Promise<void> {
  const job = await claimJob(userId, id);
  if (!job) return;
  const deadline = Date.now() + DEADLINE_MS;

  let taskId: string | null = null;
  try {
    taskId = await startGeneration({ generationId: id, ...job });
  } catch (error) {
    if (error instanceof StartRefused) {
      console.error(`Cloudinary refused generation ${id}.`, error.message);
      await failJob(userId, id, "running", FAILURE_CODES[error.why]);
      return;
    }
    // It may have started. Never send it again, only look for its image.
    console.error(`Unknown start for generation ${id}.`, error);
  }
  if (taskId) await saveTaskId(userId, id, taskId);

  while (Date.now() < deadline) {
    await sleep(taskId ? CHECK_EVERY_MS : LOOK_EVERY_MS);
    try {
      if (taskId) {
        const task = await checkGeneration(taskId);
        if (task.state === "working") continue;
        if (task.state === "failed") {
          console.error(`Generation ${id} failed: ${task.why}.`, task.detail);
          await failJob(userId, id, "running", task.why === "refused" ? "provider_refused" : "provider_unavailable");
          return;
        }
      }
      if (await finishWithImage(userId, id)) return;
    } catch (error) {
      // Checking and collecting are safe to repeat.
      console.warn(`Couldn't check generation ${id}, trying again.`, error);
    }
  }
  // One last look, then give up.
  if (!(await finishWithImage(userId, id))) await failJob(userId, id, "running", "timed_out");
}

/** Saves the job's image if Cloudinary has it. */
export async function finishWithImage(userId: string, id: string): Promise<boolean> {
  const image = await collectResult(id);
  if (!image) return false;
  await completeJob(userId, id, image);
  return true;
}
