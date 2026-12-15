/**
 * Deletes an account: files, then the rows that list them, then the sign in
 * that lets the person come back. Three systems can't share one transaction,
 * so every step is safe to repeat and trying again always starts from the top.
 */
import { destroyFiles, listUploads, type StoredFile } from "@/lib/cloudinary/erase";
import { erasePersonalRows, findFiles, findLiveJobs, findTeamPhotos, markAccountDeleting } from "@/lib/data/deletes";
import { failJob } from "@/lib/data/generations";
import { recoverJobs, STALE_MS } from "@/lib/jobs/recover";
import { toCaller, type WorkspaceId } from "@/lib/workspace";
import { deleteClerkUser, endPersonalPlan, findTeamsOnlyAdminOf } from "./clerk-account";

export type DeleteAccountResult =
  | { ok: true }
  /** The teams that would have no admin. */
  | { ok: false; reason: "only_admin"; teams: string[] }
  /** Personal ads are still being made, and an image that lands later would be left behind. */
  | { ok: false; reason: "busy" };

/** The calls that leave our database. `npm run check:deletes` makes each of them fail. */
export const services = {
  findTeamsOnlyAdminOf,
  endPersonalPlan,
  listUploads,
  destroyFiles,
  erasePersonalRows,
  deleteClerkUser,
};

/** Throws when a step fails. What is done stays done, and calling it again carries on. */
export async function deleteAccount(userId: string, use: typeof services = services): Promise<DeleteAccountResult> {
  // Always their Personal, whatever is open.
  const personal = toCaller(userId, null).workspaceId;

  const teams = await use.findTeamsOnlyAdminOf(userId);
  if (teams.length > 0) return { ok: false, reason: "only_admin", teams };

  await markAccountDeleting(userId);
  if (!(await endJobs(personal))) return { ok: false, reason: "busy" };
  await use.endPersonalPlan(userId);

  await use.destroyFiles(await findPersonalFiles(userId, personal, use.listUploads));
  await use.erasePersonalRows(personal);

  // Someone may have left a team since the first look.
  const teamsNow = await use.findTeamsOnlyAdminOf(userId);
  if (teamsNow.length > 0) return { ok: false, reason: "only_admin", teams: teamsNow };
  await use.deleteClerkUser(userId);
  return { ok: true };
}

/** Ends the Personal jobs that can end now. False while any is still being made. */
async function endJobs(personal: WorkspaceId): Promise<boolean> {
  const jobs = await findLiveJobs({ workspaceId: personal });
  for (const job of jobs.filter(({ status }) => status === "queued")) {
    await failJob(personal, job.id, "queued", "timed_out");
  }
  await recoverJobs(
    personal,
    jobs.filter(({ status, since }) => status === "running" && Date.now() - since.getTime() > STALE_MS),
  );
  return (await findLiveJobs({ workspaceId: personal })).length === 0;
}

/** Never delete the upload folder by its name: photos in a team's chats are in it too, and stay. */
async function findPersonalFiles(
  userId: string,
  personal: WorkspaceId,
  list: typeof listUploads,
): Promise<StoredFile[]> {
  const uploads = await list(userId);
  const inTeams = await findTeamPhotos(personal, uploads);
  const saved = await findFiles({ workspaceId: personal });
  const savedIds = new Set(saved.map((file) => file.publicId));
  const unsent = uploads.filter((publicId) => !inTeams.has(publicId) && !savedIds.has(publicId));
  return [...saved, ...unsent.map((publicId): StoredFile => ({ publicId, type: "authenticated" }))];
}
