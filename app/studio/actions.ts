"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { EDIT_ACTIONS, EDITS, type EditAction } from "@/lib/actions/edits";
import { isUsablePrompt } from "@/lib/actions/start";
import { requireCaller, requireUserId } from "@/lib/auth";
import { signUpload, type SignedUpload } from "@/lib/cloudinary/uploads";
import { startChatWithPhoto } from "@/lib/data/chats";
import { chooseAd, queueEdit, queueFill, retryFailedJob, sendPromptToChat, setHeadline } from "@/lib/data/generations";
import { canDrawHeadline, HEADLINE_MAX, HEADLINE_POSITIONS, tidyHeadline, type HeadlinePosition } from "@/lib/headline";
import { runJobs } from "@/lib/jobs/run";

/**
 * Signs one photo upload into the caller's private folder. It takes no input:
 * the server chooses the place and the rules.
 */
export async function createUpload(): Promise<SignedUpload> {
  const userId = await requireUserId();
  return signUpload(userId, randomUUID());
}

// Postgres text can't hold a zero character.
const promptSchema = z
  .string()
  .transform((text) => text.replaceAll("\0", "").trim())
  .pipe(z.string().min(1).max(500));

const newChatSchema = z.object({ workspaceId: z.string(), uploadId: z.uuid(), prompt: promptSchema });

type StartChatError = { error: string };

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
}): Promise<StartChatError> {
  const caller = await requireCaller();
  const parsed = newChatSchema.safeParse(input);
  if (!parsed.success) return { error: "Add a photo and describe the ad in up to 500 characters." };
  if (parsed.data.workspaceId !== caller.workspaceId) {
    return { error: "You switched teams in another tab. Check where you are and try again." };
  }

  const result = await startChatWithPhoto(caller, parsed.data);
  if (!result.ok) {
    return {
      error:
        result.reason === "photo"
          ? "We couldn't confirm that photo. Add it again."
          : "We couldn't check your photo. Try again in a moment.",
    };
  }

  // Runs after the answer is sent, so the user sees the waiting tiles at once.
  after(() => runJobs(caller.workspaceId, result.jobIds));
  // The new chat has to show in the layout's chat list.
  refresh();
  redirect(`/studio/${result.chatId}`);
}

const sendSchema = z.object({ chatId: z.uuid(), requestId: z.uuid(), prompt: promptSchema });

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Send in an existing chat: makes new ads from its product photo. The same requestId again changes nothing. */
export async function sendPrompt(input: { chatId: string; requestId: string; prompt: string }): Promise<ActionResult> {
  const caller = await requireCaller();
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Describe the ad in up to 500 characters." };

  const result = await sendPromptToChat(caller, parsed.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.reason === "busy" ? "Wait for your ads to finish first." : "This chat doesn't exist.",
    };
  }
  after(() => runJobs(caller.workspaceId, result.jobIds));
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
  const caller = await requireCaller();
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Describe the change in a few words." };
  const { action, prompt } = parsed.data;
  if (prompt.length > EDITS[action].promptMax) {
    return { ok: false, error: `Use up to ${EDITS[action].promptMax} characters.` };
  }
  if (!isUsablePrompt(action, prompt)) return { ok: false, error: "Describe it with words." };

  const result = await queueEdit(caller, parsed.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.reason === "busy" ? "Wait for your ads to finish first." : "This ad doesn't exist.",
    };
  }
  after(() => runJobs(caller.workspaceId, result.jobIds));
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
  const caller = await requireCaller();
  const parsed = extendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This ad doesn't exist." };

  const result = await queueFill(caller, parsed.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.reason === "busy" ? "Wait for your ads to finish first." : "This ad doesn't exist.",
    };
  }
  after(() => runJobs(caller.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}

const retrySchema = z.object({ generationId: z.uuid() });

/** Try again on a failed ad. Clicking twice starts one attempt. */
export async function retryVariation(input: { generationId: string }): Promise<ActionResult> {
  const caller = await requireCaller();
  const parsed = retrySchema.safeParse(input);
  const result = parsed.success ? await retryFailedJob(caller, parsed.data.generationId) : null;
  if (!result) return { ok: false, error: "This ad can't be tried again." };

  after(() => runJobs(caller.workspaceId, result.jobIds));
  refresh();
  return { ok: true };
}
