import { cx } from "./cx";

type DividerProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

/** A thin rule between groups. */
export function Divider({ orientation = "horizontal", className }: DividerProps) {
  return (
    <hr
      aria-orientation={orientation}
      className={cx(
        "shrink-0 border-0 bg-line-soft",
        orientation === "horizontal" ? "h-px w-full" : "h-auto w-px self-stretch",
        className,
      )}
    />
  );
}
