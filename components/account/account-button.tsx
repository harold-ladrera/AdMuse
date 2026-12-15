"use client";

import { useClerk, useOrganization, UserButton } from "@clerk/nextjs";
import { Settings, Users } from "lucide-react";
import { useState } from "react";
import { AFTER_AUTH_URL } from "@/lib/auth-routes";
import { accountAvatarAppearance, accountRowAppearance } from "@/lib/clerk-appearance";
import { TeamsSheet } from "./teams-sheet";

type AccountButtonProps = {
  /** row: avatar and name, full width (the sidebar). avatar: just the avatar (the top nav). */
  variant: "row" | "avatar";
};

/**
 * The account menu: Clerk's own, with Manage account and Sign out, plus our
 * two team items. Clerk owns identity and teams, so names, emails, members and
 * invitations come from Clerk and are never copied. Sign out lands on /sign-in
 * (afterSignOutUrl on the provider).
 */
export function AccountButton({ variant }: AccountButtonProps) {
  const { openOrganizationProfile } = useClerk();
  const { organization } = useOrganization();
  const [teamsOpen, setTeamsOpen] = useState(false);

  return (
    <>
      <UserButton
        showName={variant === "row"}
        appearance={variant === "row" ? accountRowAppearance : accountAvatarAppearance}
      >
        <UserButton.MenuItems>
          <UserButton.Action
            label="Switch or create a team"
            labelIcon={<Users aria-hidden strokeWidth={1.75} className="size-4" />}
            onClick={() => setTeamsOpen(true)}
          />
          {organization && (
            <UserButton.Action
              label="Manage team"
              labelIcon={<Settings aria-hidden strokeWidth={1.75} className="size-4" />}
              onClick={() => openOrganizationProfile({ afterLeaveOrganizationUrl: AFTER_AUTH_URL })}
            />
          )}
        </UserButton.MenuItems>
      </UserButton>
      <TeamsSheet open={teamsOpen} onClose={() => setTeamsOpen(false)} />
    </>
  );
}
