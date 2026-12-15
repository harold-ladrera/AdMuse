import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

const variants = {
  default: "rounded-lg border-line",
  outline: "rounded-xl border-ink",
};

type CardProps = Omit<ComponentProps<"section">, "title"> & {
  /** Section title in display type, uppercase. */
  title?: ReactNode;
  /** outline: an ink border and rounder corners, for cards people compare, such as plans. */
  variant?: keyof typeof variants;
};

/** The standard container: cream surface and a thin border. */
export function Card({ title, variant = "default", className, children, ...props }: CardProps) {
  return (
    <section
      className={cx(
        "flex min-w-0 flex-col gap-6 border bg-surface p-6 shadow-card",
        variants[variant],
        className,
      )}
      {...props}
    >
      {title && (
        <h2 className="font-display text-title uppercase text-ink">{title}</h2>
      )}
      {children}
    </section>
  );
}
