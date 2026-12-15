import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountButton } from "@/components/account/account-button";
import { WorkspaceSync } from "@/components/account/workspace-sync";
import { AccountCard } from "@/components/profile/account-card";
import { ProfileMenu, ProfileSync } from "@/components/profile/clerk-actions";
import { DeleteAccount } from "@/components/profile/delete-account";
import { Person } from "@/components/profile/person";
import { PlanCard, UsageCard } from "@/components/profile/plan-cards";
import { Portrait } from "@/components/profile/portrait";
import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
import { Skeleton } from "@/components/ui/skeleton";
import { TopNav } from "@/components/ui/top-nav";
import { requireMember } from "@/lib/auth";
import { isAccountDeleting } from "@/lib/data/deletes";
import { getBillingDate, getProfile } from "@/lib/data/profile";
import { getUsage } from "@/lib/data/studio";
import { isTeam } from "@/lib/workspace";

export const metadata: Metadata = {
  title: "My Profile · AdMuse",
};

/** Seconds. Deleting an account runs in the action's own request. */
export const maxDuration = 120;

export default function ProfilePage() {
  return (
    <div className="mx-auto flex w-full max-w-362 flex-1 flex-col gap-8 p-4 sm:px-6 xl:gap-12 xl:py-5">
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  const member = await requireMember();
  const [profile, usage, billing, deleting] = await Promise.all([
    getProfile(member.userId),
    getUsage(member.workspaceId, member.entitlements),
    getBillingDate(member),
    isAccountDeleting(member.userId),
  ]);
  const initial = (profile?.name || profile?.email || "?").charAt(0).toUpperCase();

  return (
    <>
      <TopNav usage={usage} account={<AccountButton variant="avatar" />} />
      <WorkspaceSync shown={member.workspaceId} />
      <ProfileSync />
      <main className="grid gap-x-10 gap-y-6 lg:grid-cols-[418fr_882fr] lg:grid-rows-[auto_1fr] xl:px-7">
        <div className="relative flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-1">
          <Decoration />
          <Heading />
          <Person profile={profile} />
          <PlanCard member={member} billing={billing} />
          <UsageCard usage={usage} />
          {profile && <AccountCard profile={profile} />}
        </div>
        <aside className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <div className="max-lg:hidden">
            <Portrait photoUrl={profile?.photoUrl ?? null} initial={initial} />
          </div>
          <CornerFrame corners="bottom" className="flex flex-col gap-14 max-lg:[&>span]:hidden lg:px-6 lg:pb-6">
            <ProfileMenu payer={isTeam(member) ? "org" : "user"} canManagePlan={member.canBuy} />
            <Barcode className="h-4 w-44 max-lg:hidden" />
          </CornerFrame>
        </aside>
        <div className="lg:col-start-2">
          <DeleteAccount started={deleting} />
        </div>
      </main>
    </>
  );
}

function Heading() {
  return (
    <div className="flex flex-col gap-3 pt-2">
      <h1 className="font-display text-h1 text-ink lg:text-display-md">My Profile</h1>
      <p className="text-body text-ink">Manage your account and subscription</p>
    </div>
  );
}

/** The light streak, arc and barcode at the top right. */
function Decoration() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-52 max-lg:hidden">
      <div className="absolute top-24 right-12 h-18 w-104 overflow-hidden">
        <span className="block size-104 rounded-full border border-line-soft" />
      </div>
      <GlowStreak size="profile" className="-top-6 right-50" />
      <span className="absolute top-0 right-0 size-9 rounded-tr-md border-t-2 border-r-2 border-ink" />
      <Barcode orientation="vertical" className="absolute top-5 right-4 h-32 w-4" />
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <>
      <TopNav usage={null} account={<AccountButton variant="avatar" />} />
      <main aria-busy className="grid gap-x-10 gap-y-6 lg:grid-cols-[418fr_882fr] xl:px-7">
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-1">
          <Heading />
          <div className="flex items-center gap-9">
            <Skeleton radius="lg" className="size-24 sm:size-31" />
            <div className="flex flex-col gap-3">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-5 w-40" />
            </div>
          </div>
          <Skeleton radius="lg" className="h-32 w-full" />
          <Skeleton radius="lg" className="h-32 w-full" />
          <Skeleton radius="lg" className="h-48 w-full" />
        </div>
        <div className="max-lg:hidden">
          <Skeleton radius="lg" className="aspect-418/490 w-full" />
        </div>
      </main>
    </>
  );
}
