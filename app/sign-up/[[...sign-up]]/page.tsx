import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { authFormAppearance } from "@/lib/clerk-appearance";

export const metadata: Metadata = {
  title: "Sign up · AdMuse",
};

export default function SignUpPage() {
  return (
    <AuthPage
      eyebrow="Sign up"
      title={
        <>
          Create your
          <br />
          AdMuse account
        </>
      }
      subtitle="Start creating polished product ads in minutes."
      image={{ src: "/studio-samples/ad-headphones.png", alt: "Placeholder: mint headphones among white lilies on water" }}
      caption="Turn products into stunning ads"
      imageSide="left"
    >
      {/* SignUp reads the URL (a catch-all route), so it needs a boundary. */}
      <Suspense>
        <SignUp appearance={authFormAppearance} />
      </Suspense>
    </AuthPage>
  );
}
