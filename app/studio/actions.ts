"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { signUpload, type SignedUpload } from "@/lib/cloudinary/uploads";
import { startChatWithPhoto } from "@/lib/data/chats";
import { retryFailedJob, sendPromptToChat } from "@/lib/data/generations";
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

const newChatSchema = z.object({ uploadId: z.uuid(), prompt: promptSchema });

type StartChatError = { error: string };

/**
 * Generate on a new chat: confirms the photo, saves the chat, starts its ads and opens it.
 * Returns only when something went wrong.
 */
export async function startChat(input: { uploadId: string; prompt: string }): Promise<StartChatError> {
  const userId = await requireUserId();
  const parsed = newChatSchema.safeParse(input);
  if (!parsed.success) return { error: "Add a photo and describe the ad in up to 500 characters." };

  const result = await startChatWithPhoto(userId, parsed.data);
  if (!result.ok) {
    return {
      error:
        result.reason === "photo"
          ? "We couldn't confirm that photo. Add it again."
          : "We couldn't check your photo. Try again in a moment.",
    };
  }

  // Runs after the answer is sent, so the user sees the waiting tiles at once.
  after(() => runJobs(userId, result.jobIds));
  // The new chat has to show in the layout's chat list.
  refresh();
  redirect(`/studio/${result.chatId}`);
}

const sendSchema = z.object({ chatId: z.uuid(), requestId: z.uuid(), prompt: promptSchema });

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Send in an existing chat: makes new ads from its product photo. The same requestId again changes nothing. */
export async function sendPrompt(input: { chatId: string; requestId: string; prompt: string }): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Describe the ad in up to 500 characters." };

  const result = await sendPromptToChat(userId, parsed.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.reason === "busy" ? "Wait for your ads to finish first." : "This chat doesn't exist.",
    };
  }
  after(() => runJobs(userId, result.jobIds));
  refresh();
  return { ok: true };
}

const retrySchema = z.object({ generationId: z.uuid() });

/** Try again on a failed ad. Clicking twice starts one attempt. */
export async function retryVariation(input: { generationId: string }): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = retrySchema.safeParse(input);
  const result = parsed.success ? await retryFailedJob(userId, parsed.data.generationId) : null;
  if (!result) return { ok: false, error: "This ad can't be tried again." };

  after(() => runJobs(userId, result.jobIds));
  refresh();
  return { ok: true };
}
