"use client";

import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  children: ReactNode;
};

/** A native checkbox with the AdMuse box. Works controlled or uncontrolled. */
export function Checkbox({ children, className, ...props }: CheckboxProps) {
  return (
    <label
      className={cx(
        "group inline-flex cursor-pointer items-center gap-3 text-body text-ink has-disabled:cursor-not-allowed has-disabled:opacity-50",
        className,
      )}
    >
      <span className="relative inline-flex size-5 shrink-0">
        <input
          type="checkbox"
          className="peer size-5 cursor-pointer appearance-none rounded-sm border border-line bg-surface transition-colors duration-150 checked:border-teal checked:bg-teal hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-strong disabled:cursor-not-allowed"
          {...props}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none absolute inset-0.5 hidden size-4 text-surface peer-checked:block"
        />
      </span>
      {children}
    </label>
  );
}
