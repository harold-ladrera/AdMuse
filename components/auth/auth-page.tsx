import { ClerkLoading } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { Tag } from "@/components/ui/tag";
import { TopNav } from "@/components/ui/top-nav";

type AuthPageProps = {
  /** The mint tag above the heading, such as "Sign in". */
  eyebrow: string;
  title: ReactNode;
  subtitle: string;
  image: { src: string; alt: string };
  /** The glass card over the photo. */
  caption: string;
  /** Which side the photo sits on from 1024 px. Below that it hides. */
  imageSide: "left" | "right";
  /** Clerk's form. */
  children: ReactNode;
};

/**
 * The sign in and sign up frame: our heading and Clerk's form on one side,
 * a product ad on the other, each inside camera corner brackets.
 */
export function AuthPage({ eyebrow, title, subtitle, image, caption, imageSide, children }: AuthPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-362 flex-1 flex-col gap-4 p-4 sm:px-6 xl:gap-8 xl:py-5">
      <TopNav />

      <main className="grid flex-1 gap-8 lg:grid-cols-2">
        <CornerFrame className={cx("flex overflow-hidden", imageSide === "left" && "lg:order-last")}>
          <FormDecor />
          <div className="relative mx-auto flex w-full max-w-146 flex-col justify-start gap-6 px-6 py-12 sm:px-8 lg:justify-center lg:py-10">
            <Tag variant="plan" className="self-start">
              {eyebrow}
            </Tag>
            <div className="flex flex-col gap-4">
              <h1 className="font-display text-h1 text-ink lg:text-display-md">{title}</h1>
              <p className="font-mono text-body text-ink-muted lg:text-eyebrow lg:tracking-normal">{subtitle}</p>
            </div>
            <div className="min-h-96">
              <ClerkLoading>
                <FormSkeleton />
              </ClerkLoading>
              {children}
            </div>
          </div>
        </CornerFrame>

        <CornerFrame className="hidden p-5 lg:flex">
          <figure className="relative flex min-h-160 flex-1">
            <MediaFrame
              src={image.src}
              alt={image.alt}
              sizes="(min-width: 1440px) 660px, 46vw"
              radius="xl"
              priority
              className="size-full"
            />
            <figcaption className="absolute top-8 right-8 flex max-w-58 flex-col gap-4 rounded-lg border border-surface/70 bg-surface/55 px-7 py-6 font-mono text-eyebrow tracking-normal text-ink backdrop-blur-md">
              {caption}
              <span aria-hidden className="h-1 w-20 rounded-full bg-teal-strong" />
            </figcaption>
          </figure>
        </CornerFrame>
      </main>
    </div>
  );
}

/** The faint ring and diagonal line behind the form. Decorative. */
function FormDecor() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className="absolute top-8 -left-24 size-140 rounded-full border border-line-soft/70" />
      <span className="absolute top-6 left-1/2 h-px w-80 origin-left -rotate-40 bg-line-soft" />
    </span>
  );
}

/** Stands in for Clerk's form while its script loads. */
function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading the form" className="flex flex-col gap-4">
      <Skeleton radius="full" className="h-12 w-full" />
      <Skeleton radius="full" className="h-12 w-full" />
      <Skeleton radius="full" className="h-12 w-full" />
      <Skeleton radius="full" className="mt-4 h-12 w-full" />
    </div>
  );
}
