import { cx } from "./cx";

type LogoProps = {
  /** Show the "AdMuse" wordmark next to the mark. */
  withWordmark?: boolean;
  /** current: the color of the text around it, such as on a photo. */
  tone?: "brand" | "current";
  className?: string;
};

/** Placeholder redraw of the AdMuse mark: a dot and two leaves, in teal. */
export function Logo({ withWordmark = true, tone = "brand", className }: LogoProps) {
  return (
    <span className={cx("inline-flex items-center gap-4", className)}>
      <svg
        viewBox="0 0 68 32"
        aria-hidden={withWordmark}
        aria-label={withWordmark ? undefined : "AdMuse"}
        role={withWordmark ? undefined : "img"}
        className={cx("h-8 w-17 shrink-0", tone === "brand" && "text-teal-strong")}
        fill="currentColor"
      >
        <circle cx="7" cy="9" r="7" />
        <path d="M17 31c-4 0-5-3-3-7l9-17c2-4 4-6 9-6h4c4 0 5 3 3 7l-9 17c-2 4-4 6-9 6z" />
        <path d="M41 31c-4 0-5-3-3-7l9-17c2-4 4-6 9-6h4c4 0 5 3 3 7l-9 17c-2 4-4 6-9 6z" />
      </svg>
      {withWordmark && (
        <span className="font-display text-h2 font-bold tracking-tight text-ink">AdMuse</span>
      )}
    </span>
  );
}
