import { UserButton } from "@clerk/nextjs";
import { accountAvatarAppearance, accountRowAppearance } from "@/lib/clerk-appearance";

type AccountButtonProps = {
  /** row: avatar and name, full width (the sidebar). avatar: just the avatar (the top nav). */
  variant: "row" | "avatar";
};

/**
 * The account menu: Clerk's own, with Manage account and Sign out. Clerk owns
 * identity, so the name, email and photo come from Clerk and are never copied.
 * Sign out lands on /sign-in (afterSignOutUrl on the provider).
 */
export function AccountButton({ variant }: AccountButtonProps) {
  if (variant === "row") {
    return <UserButton showName appearance={accountRowAppearance} />;
  }
  return <UserButton appearance={accountAvatarAppearance} />;
}
