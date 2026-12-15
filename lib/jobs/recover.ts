/**
 * Ends jobs whose worker is gone, for example because the server restarted.
 * It never starts anything: it looks for the image the job may have made.
 */
import { failJob } from "@/lib/data/generations";
import type { WorkspaceId } from "@/lib/workspace";
import { DEADLINE_MS, finishWithImage } from "./run";

/** Older live jobs have no worker any more. */
export const STALE_MS = DEADLINE_MS + 10_000;
/** When Cloudinary can't even say whether there is an image, stop waiting after this. */
const HOPELESS_MS = 10 * 60_000;

export type StaleJob = { id: string; status: "queued" | "running"; since: Date };

export async function recoverJobs(workspaceId: WorkspaceId, jobs: StaleJob[]): Promise<void> {
  for (const job of jobs) {
    try {
      // A queued job never reached Cloudinary. Status only moves forward, so a late worker can't start it now.
      if (job.status === "queued") await failJob(workspaceId, job.id, "queued", "timed_out");
      else if (!(await finishWithImage(workspaceId, job.id))) await failJob(workspaceId, job.id, "running", "timed_out");
    } catch (error) {
      console.error(`Couldn't recover generation ${job.id}.`, error);
      if (Date.now() - job.since.getTime() > HOPELESS_MS) await failJob(workspaceId, job.id, job.status, "timed_out");
    }
  }
}
