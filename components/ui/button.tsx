import Link from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx, focusRing, pressable } from "./cx";

export type ButtonVariant = "primary" | "action" | "secondary" | "ghost" | "danger";
export type ButtonSize = "lg" | "md" | "sm";

const variants: Record<ButtonVariant, string> = {
  // Ink: the strong neutral button.
  primary: "bg-ink text-cream hover:bg-ink-soft",
  // Yellow: the one main action on a screen.
  action: "bg-yellow text-ink hover:bg-yellow-strong hover:shadow-glow-yellow",
  secondary: "border border-ink bg-surface text-ink hover:bg-mint-soft",
  ghost: "bg-mint text-ink hover:bg-teal/50",
  // Confirms a delete. The button that only opens the question stays secondary.
  danger: "bg-danger text-cream hover:bg-danger/90",
};

const sizes: Record<ButtonSize, string> = {
  lg: "h-12 gap-4 px-6 [&_svg]:size-5",
  md: "h-10 gap-3 px-6 [&_svg]:size-4.5",
  sm: "h-8 gap-2 px-4 [&_svg]:size-4",
};

type StyleProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Lucide icon shown before the label. */
  icon?: LucideIcon;
  className?: string;
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: Omit<StyleProps, "icon">) {
  return cx(
    "inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full font-mono text-label uppercase",
    variants[variant],
    sizes[size],
    focusRing,
    pressable,
    className,
  );
}

export type ButtonProps = StyleProps &
  ComponentProps<"button"> & {
    /** Shows a spinner, marks the button busy and disables it. */
    loading?: boolean;
  };

export function Button({
  variant,
  size,
  icon: Icon,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading ? (
        <LoaderCircle aria-hidden className="animate-spin" />
      ) : (
        Icon && <Icon aria-hidden strokeWidth={1.75} />
      )}
      {children}
    </button>
  );
}

type ButtonLinkProps = StyleProps & ComponentProps<typeof Link>;

export function ButtonLink({
  variant,
  size,
  icon: Icon,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...props}>
      {Icon && <Icon aria-hidden strokeWidth={1.75} />}
      {children}
    </Link>
  );
}
