import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
import { MediaFrame } from "@/components/ui/media-frame";

const INDEX = ["Components", "Tokens", "Patterns", "Guidelines"];

export function Hero() {
  return (
    <CornerFrame className="overflow-hidden px-6 py-8 sm:px-10 xl:py-1">
      {/* Decorative ring, hairline and light streaks */}
      <span aria-hidden className="pointer-events-none absolute -top-4 left-6 size-72 rounded-full border border-line-soft" />
      <span aria-hidden className="pointer-events-none absolute top-40 left-20 h-px w-96 -rotate-40 bg-line-soft" />
      <GlowStreak className="top-24 left-6 xl:left-14" />
      <GlowStreak className="top-6 left-1/3 hidden xl:block xl:left-140" />

      <div className="relative grid items-center gap-8 xl:grid-cols-[1fr_auto_auto] xl:gap-14">
        <div className="flex flex-col gap-6 xl:pl-24">
          <h1 className="font-display text-display-sm uppercase xl:text-display">
            Design
            <br />
            System
          </h1>
          <p className="font-mono text-label tracking-widest uppercase sm:text-eyebrow">
            The visual language of AdMuse
          </p>
        </div>

        <MediaFrame
          src="/design-system/hero-portrait.png"
          alt="Placeholder: portrait of a woman with a clear visor"
          sizes="(min-width: 1280px) 446px, 100vw"
          priority
          radius="xl"
          className="aspect-446/246 w-full xl:w-111.5"
        />

        <div className="hidden items-center gap-12 xl:flex">
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-3 font-mono text-eyebrow tracking-wider uppercase">
              {INDEX.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <span aria-hidden className="mt-4 h-0.5 w-20 rounded-full bg-teal-strong" />
          </div>
          <Barcode orientation="vertical" className="h-44 w-4" />
        </div>
      </div>
    </CornerFrame>
  );
}
