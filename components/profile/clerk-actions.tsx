"use client";

import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { SubscriptionDetailsButton } from "@clerk/nextjs/experimental";
import { ArrowRight, CreditCard, LogOut, Pencil, SlidersHorizontal, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useHydrated } from "@/components/account/use-hydrated";
import { Button, type ButtonProps } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { NavButton, NavItem, NavMenu } from "@/components/ui/nav-menu";
import { PROFILE_URL } from "@/lib/auth-routes";

/** Opens Clerk's own account screen. Name, photo, email and password are changed there and never copied. */
function useOpenAccount() {
  const { openUserProfile } = useClerk();
  return (page?: "security") => openUserProfile(page && { __experimental_startPath: `/${page}` });
}

export function EditProfileButton() {
  const openAccount = useOpenAccount();
  return (
    <Button variant="secondary" size="lg" icon={Pencil} className="max-sm:w-full" onClick={() => openAccount()}>
      Edit profile
    </Button>
  );
}

export function EditPhotoButton() {
  const openAccount = useOpenAccount();
  return <IconButton icon={Pencil} label="Change your photo" shape="round" size="sm" onClick={() => openAccount()} />;
}

export function PasswordButton({ hasPassword }: { hasPassword: boolean }) {
  const openAccount = useOpenAccount();
  return (
    <Button variant="secondary" size="sm" onClick={() => openAccount("security")}>
      {hasPassword ? "Change" : "Set"}
    </Button>
  );
}

type PlanScreenProps = {
  /** Who pays for what is open. */
  payer: "user" | "org";
  children: React.ReactElement;
};

/** Opens Clerk's subscription screen: the plan, its payments and Cancel. */
function PlanScreen({ payer, children }: PlanScreenProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { isLoaded, userId, orgId, getToken } = useAuth();
  // Clerk's button throws when signed out, or for a team while Personal is open.
  if (!hydrated || !isLoaded || !userId || (payer === "org" && !orgId)) return children;

  async function showNewPlan() {
    await getToken({ skipCache: true }).catch(() => null);
    router.refresh();
  }

  return (
    <SubscriptionDetailsButton for={payer === "org" ? "organization" : "user"} onSubscriptionCancel={showNewPlan}>
      {children}
    </SubscriptionDetailsButton>
  );
}

export function ManagePlanButton({ payer, ...look }: { payer: "user" | "org" } & Pick<ButtonProps, "className">) {
  return (
    <PlanScreen payer={payer}>
      <Button variant="action" size="lg" {...look}>
        Manage plan
        <ArrowRight aria-hidden strokeWidth={1.75} />
      </Button>
    </PlanScreen>
  );
}

/** The menu beside the profile. `canManagePlan` is false for a team's members. Clerk checks it again. */
export function ProfileMenu({ payer, canManagePlan }: { payer: "user" | "org"; canManagePlan: boolean }) {
  const openAccount = useOpenAccount();
  const { signOut } = useClerk();
  const billing = (
    <NavButton icon={CreditCard} disabled={!canManagePlan}>
      Plan &amp; Billing
    </NavButton>
  );
  return (
    <NavMenu label="Profile">
      <NavItem href={PROFILE_URL} icon={User} size="lg" active>
        Profile
      </NavItem>
      {canManagePlan ? <PlanScreen payer={payer}>{billing}</PlanScreen> : billing}
      <NavButton icon={SlidersHorizontal} onClick={() => openAccount()}>
        Account Settings
      </NavButton>
      <li aria-hidden className="h-4" />
      <NavButton icon={LogOut} onClick={() => signOut()}>
        Sign Out
      </NavButton>
    </NavMenu>
  );
}

/** Shows a new name, photo or email after it is changed in Clerk's screen. */
export function ProfileSync() {
  const { user } = useUser();
  const router = useRouter();
  const updatedAt = user?.updatedAt?.getTime();
  const shown = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (updatedAt === undefined) return;
    if (shown.current !== undefined && shown.current !== updatedAt) router.refresh();
    shown.current = updatedAt;
  }, [updatedAt, router]);

  return null;
}
