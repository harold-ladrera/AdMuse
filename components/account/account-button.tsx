"use client";

import { UNSAFE_PortalProvider as PortalProvider, useClerk, useOrganization, UserButton } from "@clerk/nextjs";
import { Settings, User, Users } from "lucide-react";
import { useRef, useState } from "react";
import { AFTER_AUTH_URL, PROFILE_URL } from "@/lib/auth-routes";
import { accountAvatarAppearance, accountRowAppearance } from "@/lib/clerk-appearance";
import { TeamsSheet } from "./teams-sheet";
import { useHydrated } from "./use-hydrated";

type AccountButtonProps = {
  /** row: avatar and name, full width (the sidebar). avatar: just the avatar (the top nav). */
  variant: "row" | "avatar";
};

/**
 * The account menu: Clerk's own, with Manage account and Sign out, plus our
 * profile page and two team items. Clerk owns identity and teams, so names, emails, members and
 * invitations come from Clerk and are never copied. Sign out lands on /sign-in
 * (afterSignOutUrl on the provider).
 */
export function AccountButton({ variant }: AccountButtonProps) {
  const { openOrganizationProfile } = useClerk();
  const { organization } = useOrganization();
  const [teamsOpen, setTeamsOpen] = useState(false);
  const hydrated = useHydrated();
  const ref = useRef<HTMLSpanElement>(null);
  if (!hydrated) return null;

  // Inside the phone drawer, a modal dialog, anything added to the page itself would open behind it.
  const getContainer = () => ref.current?.closest("dialog") ?? null;

  return (
    <span ref={ref} className="contents">
      <PortalProvider getContainer={getContainer}>
        <UserButton
          showName={variant === "row"}
          appearance={variant === "row" ? accountRowAppearance : accountAvatarAppearance}
        >
          <UserButton.MenuItems>
            <UserButton.Link
              label="Profile"
              href={PROFILE_URL}
              labelIcon={<User aria-hidden strokeWidth={1.75} className="size-4" />}
            />
            <UserButton.Action
              label="Switch or create a team"
              labelIcon={<Users aria-hidden strokeWidth={1.75} className="size-4" />}
              onClick={() => setTeamsOpen(true)}
            />
            {organization && (
              <UserButton.Action
                label="Manage team"
                labelIcon={<Settings aria-hidden strokeWidth={1.75} className="size-4" />}
                onClick={() => openOrganizationProfile({ afterLeaveOrganizationUrl: AFTER_AUTH_URL, getContainer })}
              />
            )}
          </UserButton.MenuItems>
        </UserButton>
      </PortalProvider>
      <TeamsSheet open={teamsOpen} onClose={() => setTeamsOpen(false)} returnTo={AFTER_AUTH_URL} />
    </span>
  );
}
