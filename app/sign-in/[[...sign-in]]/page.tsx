import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { authFormAppearance } from "@/lib/clerk-appearance";

export const metadata: Metadata = {
  title: "Sign in · AdMuse",
};

export default function SignInPage() {
  return (
    <AuthPage
      eyebrow="Sign in"
      title={
        <>
          Continue
          <br />
          with AdMuse
        </>
      }
      subtitle="Sign in to create, edit, and generate product ads with AI."
      image={{ src: "/studio-samples/ad-perfume.png", alt: "Placeholder: a perfume bottle among white lilies on water" }}
      caption="Turn your products into stunning ads with AI"
      imageSide="right"
    >
      {/* SignIn reads the URL (a catch-all route), so it needs a boundary. */}
      <Suspense>
        <SignIn appearance={authFormAppearance} />
      </Suspense>
    </AuthPage>
  );
}
