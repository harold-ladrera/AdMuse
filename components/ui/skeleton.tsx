import { cx } from "./cx";

type SkeletonProps = {
  radius?: "md" | "lg" | "full";
  /** Set the size here, such as "h-4 w-32". */
  className: string;
};

const radii = { md: "rounded-md", lg: "rounded-lg", full: "rounded-full" };

/** A placeholder block shown while data loads. Decorative. */
export function Skeleton({ radius = "md", className }: SkeletonProps) {
  return (
    <span
      aria-hidden
      className={cx("block animate-pulse bg-mist motion-reduce:animate-none", radii[radius], className)}
    />
  );
}
