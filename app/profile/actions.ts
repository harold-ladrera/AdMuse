"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { deleteAccount, type DeleteAccountResult } from "@/lib/account/delete";
import { requireUserId } from "@/lib/auth";

const confirmSchema = z.object({ confirm: z.literal("DELETE") });

export type DeleteAnswer = { ok: true } | { ok: false; error: string; teams?: string[] };

/** Deletes the caller's account. After a failure the same call carries on where it stopped. */
export async function deleteMyAccount(input: { confirm: string }): Promise<DeleteAnswer> {
  const userId = await requireUserId();
  if (!confirmSchema.safeParse(input).success) return { ok: false, error: "Type DELETE to confirm." };

  let result: DeleteAccountResult;
  try {
    result = await deleteAccount(userId);
  } catch (error) {
    console.error("Deleting an account stopped.", error);
    refresh();
    return { ok: false, error: "Something didn't answer, so we couldn't finish. Try again to carry on." };
  }
  if (result.ok) return { ok: true };
  refresh();
  if (result.reason === "busy") {
    return { ok: false, error: "Your last ads are still being made. Try again in a minute." };
  }
  const names = new Intl.ListFormat("en").format(result.teams);
  return {
    ok: false,
    error: `You're the only admin of ${names}. Make someone else an admin there first, then delete your account.`,
    teams: result.teams,
  };
}
