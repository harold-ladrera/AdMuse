"use client";

import { OrganizationList } from "@clerk/nextjs";
import { Sheet } from "@/components/ui/sheet";
import { AFTER_AUTH_URL } from "@/lib/auth-routes";
import { teamsListAppearance } from "@/lib/clerk-appearance";
import { WorkspaceName } from "./workspace-name";

/**
 * Clerk's list of Personal, the user's teams and their invitations, with
 * create. Opening one goes to a new chat, because the chat on screen belongs
 * to the workspace they left.
 */
export function TeamsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Clerk asks for the address when the user is done, after the invite step of a new team.
  const leave = () => {
    onClose();
    return AFTER_AUTH_URL;
  };

  return (
    <Sheet open={open} onClose={onClose} label="Your teams">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-h2 text-ink">Your teams</h2>
        <p className="text-body text-ink-muted">Everyone in a team sees its chats. Personal is only yours.</p>
        <p className="text-body text-ink">
          Open now: <strong className="font-semibold"><WorkspaceName /></strong>
        </p>
      </div>
      {open && (
        <OrganizationList
          afterSelectOrganizationUrl={leave}
          afterSelectPersonalUrl={leave}
          afterCreateOrganizationUrl={leave}
          appearance={teamsListAppearance}
        />
      )}
    </Sheet>
  );
}
