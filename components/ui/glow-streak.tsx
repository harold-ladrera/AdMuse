import { cx } from "./cx";

/** A soft diagonal teal light streak. Decorative; position it with className. */
export function GlowStreak({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "pointer-events-none absolute h-40 w-5 rotate-35 rounded-full bg-linear-to-b from-transparent via-teal to-transparent blur-glow",
        className,
      )}
    />
  );
}
