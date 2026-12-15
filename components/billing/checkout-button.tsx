"use client";

import { useAuth } from "@clerk/nextjs";
import { CheckoutButton as ClerkCheckoutButton } from "@clerk/nextjs/experimental";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/components/account/use-hydrated";
import { Button, type ButtonProps } from "@/components/ui/button";
import { AFTER_AUTH_URL } from "@/lib/auth-routes";

type CheckoutButtonProps = Pick<ButtonProps, "variant" | "size" | "children"> & {
  /** Clerk's id of the plan. */
  planId: string;
  payer: "user" | "org";
};

/**
 * Opens Clerk's checkout for one plan. Clerk takes the payment and puts the
 * plan in the session token, which is all our server believes. Afterwards this
 * only asks for a new token, so the page doesn't wait for the old one to end.
 */
export function CheckoutButton({ planId, payer, ...button }: CheckoutButtonProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { isLoaded, userId, orgId, getToken } = useAuth();

  // Clerk's button throws when signed out, or for a team plan while Personal is open.
  if (!hydrated || !isLoaded || !userId || (payer === "org" && !orgId)) return <Button {...button} disabled />;

  async function showNewPlan() {
    await getToken({ skipCache: true }).catch(() => null);
    router.refresh();
  }

  return (
    <ClerkCheckoutButton
      planId={planId}
      planPeriod="month"
      for={payer === "org" ? "organization" : "user"}
      onSubscriptionComplete={showNewPlan}
      newSubscriptionRedirectUrl={AFTER_AUTH_URL}
    >
      <Button {...button} />
    </ClerkCheckoutButton>
  );
}
