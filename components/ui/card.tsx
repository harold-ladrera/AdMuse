import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

type CardProps = Omit<ComponentProps<"section">, "title"> & {
  /** Section title in display type, uppercase. */
  title?: ReactNode;
};

/** The standard container: cream surface, thin line border, rounded-lg. */
export function Card({ title, className, children, ...props }: CardProps) {
  return (
    <section
      className={cx(
        "flex min-w-0 flex-col gap-6 rounded-lg border border-line bg-surface p-6 shadow-card",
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
