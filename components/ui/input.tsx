import type { LucideIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx";

type InputProps = ComponentProps<"input"> & {
  /** Visible label is optional; without it, pass aria-label. */
  label?: string;
  icon?: LucideIcon;
  /** Error text. Marks the input invalid and links the message. */
  error?: string;
  /** Content at the start of the field, such as an attach button. */
  leading?: ReactNode;
  /** Content at the end of the field, such as a toggle button. */
  trailing?: ReactNode;
  /** soft: line-soft border (forms). strong: ink border (the studio composer). */
  appearance?: "soft" | "strong";
  className?: string;
};

export function Input({
  label,
  icon: Icon,
  error,
  leading,
  trailing,
  appearance = "soft",
  className,
  id,
  ...props
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;

  return (
    <div className={cx("flex flex-col gap-2", className)}>
      {label && (
        <label htmlFor={inputId} className="text-label text-ink">
          {label}
        </label>
      )}
      <div
        className={cx(
          "flex h-12 items-center gap-3 rounded-full border bg-surface px-5 text-ink transition-[border-color,box-shadow] duration-150 [&>svg]:size-5 [&>svg]:shrink-0",
          error
            ? "border-danger"
            : appearance === "strong"
              ? "border-ink focus-within:border-teal-strong"
              : "border-line-soft hover:border-line focus-within:border-teal-strong",
          "focus-within:shadow-focus",
          "has-disabled:cursor-not-allowed has-disabled:opacity-50",
        )}
      >
        {leading}
        {Icon && <Icon aria-hidden strokeWidth={1.75} />}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-subtle disabled:cursor-not-allowed"
          {...props}
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} className="px-5 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
