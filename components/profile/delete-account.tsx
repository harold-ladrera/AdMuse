"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";
import { deleteMyAccount } from "@/app/profile/actions";
import { TeamsButton } from "@/components/account/teams-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PROFILE_URL, SIGN_IN_URL } from "@/lib/auth-routes";

const WORD = "DELETE";
/** Clerk may not answer for a user that is gone. */
const SIGN_OUT_MS = 3_000;

/** `started`: an earlier try stopped halfway, so this one finishes it. */
export function DeleteAccount({ started }: { started: boolean }) {
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [teams, setTeams] = useState<string[]>([]);
  // Not a transition: Clerk's sign out waits for a navigation, which would wait for the transition.
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setWord("");
    setError(null);
    setTeams([]);
  }

  async function confirm() {
    setError(null);
    setTeams([]);
    setPending(true);
    try {
      const result = await deleteMyAccount({ confirm: word });
      if (!result.ok) {
        setError(result.error);
        setTeams(result.teams ?? []);
        setPending(false);
        return;
      }
    } catch {
      setError("We lost the connection. Try again to finish.");
      setPending(false);
      return;
    }
    // Still pending, so nothing can be clicked while the page leaves.
    await Promise.race([signOut().catch(() => null), new Promise((resolve) => setTimeout(resolve, SIGN_OUT_MS))]);
    window.location.assign(SIGN_IN_URL);
  }

  return (
    <>
      <Card variant="outline" className={started ? "border-danger!" : undefined} aria-labelledby="delete-title">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
          <div className="flex flex-1 flex-col gap-2">
            <h2 id="delete-title" className="font-display text-h2 text-ink">
              {started ? "Your account is being deleted" : "Delete account"}
            </h2>
            <p className="text-label text-ink-muted">
              {started
                ? "It didn't finish last time. You can't make new ads. Finish deleting to remove what is left."
                : "Removes your Personal chats, photos and ads, and your sign in. What you made in teams stays with them."}
            </p>
          </div>
          <Button variant={started ? "danger" : "secondary"} onClick={() => setOpen(true)}>
            {started ? "Finish deleting" : "Delete account"}
          </Button>
        </div>
      </Card>

      <Dialog
        open={open}
        onClose={close}
        busy={pending}
        title="Delete your account?"
        actions={
          <>
            <Button variant="secondary" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" loading={pending} disabled={word !== WORD} onClick={confirm}>
              Delete account
            </Button>
          </>
        }
      >
        <p>
          <strong className="font-semibold text-ink">Goes now:</strong> your Personal chats, photos, ads and usage, your Pro
          plan if you have one, without a refund, and your sign in.
        </p>
        <p>
          <strong className="font-semibold text-ink">Stays:</strong> chats and ads you made in a team. They belong to the team.
        </p>
        <p>This can&apos;t be undone or stopped once it starts.</p>
        <Input
          label={`Type ${WORD} to confirm`}
          value={word}
          onChange={(event) => setWord(event.target.value)}
          disabled={pending}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        {pending && <p role="status">Deleting. This can take a minute, so keep this page open.</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {teams.length > 0 && (
          <span>
            <TeamsButton variant="secondary" size="sm" returnTo={PROFILE_URL}>
              Open your teams
            </TeamsButton>
          </span>
        )}
      </Dialog>
    </>
  );
}
