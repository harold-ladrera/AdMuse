"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { signUpload, type SignedUpload } from "@/lib/cloudinary/uploads";
import { startChatWithPhoto } from "@/lib/data/chats";

/**
 * Signs one photo upload into the caller's private folder. It takes no input:
 * the server chooses the place and the rules.
 */
export async function createUpload(): Promise<SignedUpload> {
  const userId = await requireUserId();
  return signUpload(userId, randomUUID());
}

const newChatSchema = z.object({
  uploadId: z.uuid(),
  // Postgres text can't hold a zero character.
  prompt: z
    .string()
    .transform((text) => text.replaceAll("\0", "").trim())
    .pipe(z.string().min(1).max(500)),
});

type StartChatError = { error: string };

/**
 * Generate on a new chat: confirms the photo, saves the chat and opens it.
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

  // The new chat has to show in the layout's chat list.
  refresh();
  redirect(`/studio/${result.chatId}`);
}
