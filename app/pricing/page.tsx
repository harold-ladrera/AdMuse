import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanCard } from "@/components/pricing/plan-card";
import { PricingHeader } from "@/components/pricing/pricing-header";
import { Barcode } from "@/components/ui/barcode";
import { Button, ButtonLink } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
import { MediaFrame } from "@/components/ui/media-frame";
import { Tag } from "@/components/ui/tag";
import { TopNav } from "@/components/ui/top-nav";
import { requireCallerOrNull } from "@/lib/auth";
import { AFTER_AUTH_URL, SIGN_UP_URL } from "@/lib/auth-routes";
import { PLANS, type Plan } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Pricing · AdMuse",
  description: "Compare AdMuse's Free, Pro and Team plans.",
};

/** Public and prerendered. Only the header and Free's button wait for the session. */
export default function PricingPage() {
  const { free, pro, team } = PLANS;

  return (
    <div className="mx-auto flex w-full max-w-362 flex-1 flex-col gap-4 p-4 sm:px-6 xl:gap-8 xl:py-5">
      <Suspense fallback={<TopNav active="pricing" />}>
        <PricingHeader />
      </Suspense>

      <main className="flex flex-1 flex-col">
        <CornerFrame className="grid flex-1 content-center gap-8 px-4 py-8 sm:px-8 xl:grid-cols-[300fr_1000fr] xl:gap-6">
          <Intro />
          <div className="grid gap-6 lg:grid-cols-3">
            <PlanCard
              plan={free}
              description="Try AdMuse and create your first ads."
              features={[
                <Generations key="generations" plan={free} />,
                variations(free),
                "Edit, background and remove",
                "Square, 4:5 and 16:9 sizes",
              ]}
              action={
                <Suspense fallback={<GetStarted />}>
                  <FreeAction />
                </Suspense>
              }
            />
            <PlanCard
              plan={pro}
              highlighted
              description="More ads and more options, for creators and businesses."
              features={[<Generations key="generations" plan={pro} />, variations(pro), ...extras(pro)]}
              action={<ComingSoon plan={pro} variant="action" />}
            />
            <PlanCard
              plan={team}
              description="One plan and one shared allowance for your team."
              features={[
                <Generations key="generations" plan={team} />,
                `Up to ${team.maxPeople} people`,
                `Everything in ${pro.name}`,
              ]}
              action={<ComingSoon plan={team} variant="secondary" />}
            />
          </div>
        </CornerFrame>
      </main>

      <PageFooter />
    </div>
  );
}

function Intro() {
  return (
    <div className="grid items-center gap-8 md:grid-cols-2 xl:flex xl:flex-col xl:items-stretch">
      <div className="flex flex-col items-start gap-6">
        <Tag variant="neutral">
          Pricing
          <ArrowRight aria-hidden strokeWidth={1.75} />
        </Tag>
        <h1 className="font-display text-display-sm uppercase">
          Choose
          <br />
          your plan
        </h1>
        <p className="max-w-72">
          Generate, edit, and create <span className="whitespace-nowrap">high-impact</span> product ads with AI.
        </p>
      </div>

      <CornerFrame size="sm" className="hidden p-4 md:flex xl:mt-auto">
        <GlowStreak className="-top-24 right-4 hidden xl:block" />
        <MediaFrame
          src="/studio-samples/ad-perfume.png"
          alt="Placeholder: a perfume bottle among white lilies on water"
          sizes="(min-width: 1280px) 270px, 46vw"
          radius="xl"
          priority
          className="aspect-4/3 w-full xl:aspect-4/5"
        />
      </CornerFrame>
    </div>
  );
}

function Generations({ plan }: { plan: Plan }) {
  return (
    <>
      <strong className="font-bold">{plan.generations.toLocaleString("en-US")}</strong> generations / month
      {plan.maxPeople > 1 && ", shared"}
    </>
  );
}

function variations(plan: Plan): string {
  return `${plan.variations} variations per prompt`;
}

function extras(plan: Plan): string[] {
  return [...(plan.hdDownload ? ["HD downloads"] : []), ...(plan.fullHistory ? ["Full chat history"] : [])];
}

async function FreeAction() {
  const caller = await requireCallerOrNull();
  if (!caller) return <GetStarted />;
  return (
    <ButtonLink href={AFTER_AUTH_URL} variant="secondary" size="lg">
      Open studio
    </ButtonLink>
  );
}

function GetStarted() {
  return (
    <ButtonLink href={SIGN_UP_URL} variant="secondary" size="lg">
      Get started
    </ButtonLink>
  );
}

/** Stands in for checkout until billing is built. */
function ComingSoon({ plan, variant }: { plan: Plan; variant: "action" | "secondary" }) {
  return (
    <Button variant={variant} size="lg" disabled aria-label={`${plan.name}: coming soon`}>
      Coming soon
    </Button>
  );
}

/** The design's barcode and label. Decorative. */
function PageFooter() {
  return (
    <div
      aria-hidden
      className="flex items-center justify-end px-4 font-mono text-label uppercase text-ink-subtle sm:justify-between sm:px-8"
    >
      <span className="hidden sm:block">
        <Barcode className="h-5 w-42" />
      </span>
      <span className="flex items-center gap-4">
        AdMuse / Pricing
        <span className="flex gap-1.5">
          <span className="size-3 rounded-sm bg-ink-subtle" />
          <span className="size-3 rounded-sm bg-ink-subtle" />
          <span className="size-3 rounded-sm bg-ink-subtle" />
        </span>
      </span>
    </div>
  );
}
