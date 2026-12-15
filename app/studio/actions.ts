"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { EDIT_ACTIONS, EDITS, type EditAction } from "@/lib/actions/edits";
import { isUsablePrompt } from "@/lib/actions/start";
import { requireCaller, requireMember, requireUserId } from "@/lib/auth";
import { AFTER_AUTH_URL } from "@/lib/auth-routes";
import { signUpload, type SignedUpload } from "@/lib/cloudinary/uploads";
import { startChatWithPhoto } from "@/lib/data/chats";
import { deleteChat, isAccountDeleting } from "@/lib/data/deletes";
import { chooseAd, queueEdit, queueFill, retryFailedJob, sendPromptToChat, setHeadline, type SendResult, type NotAllowed } from "@/lib/data/generations";
import { MIN_VARIATIONS, type Member } from "@/lib/entitlements";
import { canDrawHeadline, HEADLINE_MAX, HEADLINE_POSITIONS, tidyHeadline, type HeadlinePosition } from "@/lib/headline";
import { runJobs } from "@/lib/jobs/run";

export type UploadAnswer = SignedUpload | { error: string };

const DELETING = "Your account is being deleted. Finish it on your profile.";

/**
 * Signs one photo upload into the caller's private folder. It takes no input:
 * the server chooses the place and the rules.
 */
export async function createUpload(): Promise<UploadAnswer> {
  const userId = await requireUserId();
  if (await isAccountDeleting(userId)) return { error: DELETING };
  return signUpload(userId, randomUUID());
}

// Postgres text can't hold a zero character.
const promptSchema = z
  .string()
  .transform((text) => text.replaceAll("\0", "").trim())
  .pipe(z.string().min(1).max(500));

/** How many ads one prompt makes. The plan's own limit is checked after this. */
const countSchema = z.number().int().min(MIN_VARIATIONS).max(4);

const newChatSchema = z.object({ workspaceId: z.string(), uploadId: z.uuid(), prompt: promptSchema, count: countSchema });

type StartChatError = { error: string };

/** Why a paid action was stopped. Nothing was charged. */
function planMessage(result: NotAllowed, { entitlements }: Member): string {
  if (result.reason === "deleting") return DELETING;
  if (entitlements.plan === "unpaid_team") return "This team needs the Team plan to make ads.";
  if (result.reason === "variations") return `Your plan makes up to ${result.max} ads per prompt.`;
  if (result.left === 0) return "You've used all of this month's generations.";
  return `This needs ${result.needed} generation${result.needed === 1 ? "" : "s"} and you have ${result.left} left.`;
}

type Refusal = Extract<SendResult, { ok: false }>;

function refuse(result: Refusal, member: Member, missing: string): { ok: false; error: string } {
  if (result.reason === "missing") return { ok: false, error: missing };
  if (result.reason === "busy") return { ok: false, error: "Wait for your ads to finish first." };
  return { ok: false, error: planMessage(result, member) };
}

/**
 * Generate on a new chat: confirms the photo, saves the chat, starts its ads and opens it.
 * `workspaceId` is where the page was opened. It is only compared with the session, so a tab
 * left on Personal can't put a chat in a team.
 * Returns only when something went wrong.
 */
export async function startChat(input: {
  workspaceId: string;
  uploadId: string;
  prompt: string;
  count: number;
}): Promise<StartChatError> {
  const member = await requireMember();
  const parsed = newChatSchema.safeParse(input);
  if (!parsed.success) return { error: "Add a photo and describe the ad in up to 500 characters." };
  if (parsed.data.workspaceId !== member.workspaceId) {
    return { error: "You switched teams in another tab. Check where you are and try again." };
  }

  const result = await startChatWithPhoto(member, parsed.data);
  if (!result.ok) {
    if (result.reason === "photo") return { error: "We couldn't confirm that photo. Add it again." };
    if (result.reason === "unavailable") return { error: "We couldn't check your photo. Try again in a moment." };
    return { error: planMessage(result, member) };
  }

  // Runs after the answer is sent, so the user sees the waiting tiles at once.
  after(() => runJobs(member.workspaceId, result.jobIds));
  // The new chat has to show in the layout's chat list.
  refresh();
  redirect(`/studio/${result.chatId}`);
}

const sendSchema = z.object({ chatId: z.uuid(), requestId: z.uuid(), prompt: promptSchema, count: countSchema });

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Send in an existing chat: makes new ads from its product photo. The same requestId again changes nothing. */
export async function sendPrompt(input: {
  chatId: string;
  requestId: string;
  prompt: string;
  count: number;
}): Promise<ActionResult> {
  const member = await requireMember();
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Describe the ad in up to 500 characters." };

  const result = await sendPromptToChat(member, parsed.data);
  if (!result.ok) return refuse(result, member, "This chat doesn't exist.");
  after(() => runJobs(member.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}

const editSchema = z.object({
  chatId: z.uuid(),
  requestId: z.uuid(),
  adId: z.uuid(),
  action: z.enum(EDIT_ACTIONS),
  prompt: promptSchema,
});

/** Edit, Background or Remove: makes one new version of a finished ad. The same requestId again changes nothing. */
export async function editAd(input: {
  chatId: string;
  requestId: string;
  adId: string;
  action: EditAction;
  prompt: string;
}): Promise<ActionResult> {
  const member = await requireMember();
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Describe the change in a few words." };
  const { action, prompt } = parsed.data;
  if (prompt.length > EDITS[action].promptMax) {
    return { ok: false, error: `Use up to ${EDITS[action].promptMax} characters.` };
  }
  if (!isUsablePrompt(action, prompt)) return { ok: false, error: "Describe it with words." };

  const result = await queueEdit(member, parsed.data);
  if (!result.ok) return refuse(result, member, "This ad doesn't exist.");
  after(() => runJobs(member.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}

const selectSchema = z.object({ chatId: z.uuid(), adId: z.uuid() });

/** Saves which ad the chat opens on. */
export async function selectAd(input: { chatId: string; adId: string }): Promise<ActionResult> {
  const caller = await requireCaller();
  const parsed = selectSchema.safeParse(input);
  const chosen = parsed.success && (await chooseAd(caller.workspaceId, parsed.data.chatId, parsed.data.adId));
  return chosen ? { ok: true } : { ok: false, error: "This ad doesn't exist." };
}

const headlineSchema = z.object({
  chatId: z.uuid(),
  adId: z.uuid(),
  text: z.string().max(500).transform(tidyHeadline),
  position: z.enum(HEADLINE_POSITIONS),
});

/** Saves the headline drawn on an ad. Empty text removes it. It costs nothing. */
export async function saveHeadline(input: {
  chatId: string;
  adId: string;
  text: string;
  position: HeadlinePosition;
}): Promise<ActionResult> {
  const caller = await requireCaller();
  const parsed = headlineSchema.safeParse(input);
  if (!parsed.success || parsed.data.text.length > HEADLINE_MAX) {
    return { ok: false, error: `Use up to ${HEADLINE_MAX} characters.` };
  }
  const { chatId, adId, text, position } = parsed.data;
  if (!canDrawHeadline(text)) {
    return { ok: false, error: "Use Latin letters, numbers and common signs. Emoji can't be drawn on the ad." };
  }
  const saved = await setHeadline(caller.workspaceId, chatId, adId, text ? { text, position } : null);
  if (!saved) return { ok: false, error: "This ad doesn't exist." };
  refresh();
  return { ok: true };
}

const extendSchema = z.object({ chatId: z.uuid(), requestId: z.uuid(), adId: z.uuid() });

/** Makes the 16 by 9 image of an ad. When the ad already has one, nothing starts. */
export async function extendAd(input: { chatId: string; requestId: string; adId: string }): Promise<ActionResult> {
  const member = await requireMember();
  const parsed = extendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This ad doesn't exist." };

  const result = await queueFill(member, parsed.data);
  if (!result.ok) return refuse(result, member, "This ad doesn't exist.");
  after(() => runJobs(member.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}

const retrySchema = z.object({ generationId: z.uuid() });

const deleteSchema = z.object({ chatId: z.uuid(), isOpenChat: z.boolean() });

/** Hides a chat for everyone in the workspace. `npm run clean:chats` erases its files later. */
export async function removeChat(input: { chatId: string; isOpenChat: boolean }): Promise<ActionResult> {
  const caller = await requireCaller();
  const parsed = deleteSchema.safeParse(input);
  const deleted = parsed.success && (await deleteChat(caller.workspaceId, parsed.data.chatId));
  // Also when it was already gone, so a list that still shows it catches up.
  refresh();
  if (!deleted) return { ok: false, error: "This chat doesn't exist." };
  if (parsed.data.isOpenChat) redirect(AFTER_AUTH_URL);
  return { ok: true };
}

/** Try again on a failed ad. Clicking twice starts one attempt. */
export async function retryVariation(input: { generationId: string }): Promise<ActionResult> {
  const member = await requireMember();
  const parsed = retrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This ad can't be tried again." };

  const result = await retryFailedJob(member, parsed.data.generationId);
  if (!result.ok) return refuse(result, member, "This ad can't be tried again.");

  after(() => runJobs(member.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}
