import { cx } from "./cx";

const sizes = {
  md: "h-40 w-5 rotate-35",
  // Wide and leaning the other way, to cross a card's top right corner.
  lg: "h-120 w-12 -rotate-45",
  // Between the two, beside the profile heading.
  profile: "h-64 w-10 rotate-45",
};

type GlowStreakProps = { size?: keyof typeof sizes; className?: string };

/** A soft diagonal teal light streak. Decorative; position it with className. */
export function GlowStreak({ size = "md", className }: GlowStreakProps) {
  return (
    <span
      aria-hidden
      className={cx(
        "pointer-events-none absolute rounded-full bg-linear-to-b from-transparent via-teal to-transparent blur-glow",
        sizes[size],
        className,
      )}
    />
  );
}
