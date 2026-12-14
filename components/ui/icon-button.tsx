import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx, focusRing, pressable } from "./cx";

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  /** Accessible name; icon-only buttons need one. */
  label: string;
  /** square: tool buttons. round: header buttons like the bell. */
  shape?: "square" | "round";
  /** outlined: bordered tool button. bare: no border or shadow, for inline actions. */
  appearance?: "outlined" | "bare";
  /** md is 44 px, sm is 32 px. */
  size?: "md" | "sm";
  /** For toggles such as Favorite. Renders aria-pressed and a mint fill. */
  pressed?: boolean;
};

const appearances = {
  outlined:
    "border border-line-soft bg-surface shadow-control hover:border-line hover:bg-mint-soft aria-pressed:border-teal aria-pressed:bg-mint",
  bare: "hover:bg-mint-soft aria-pressed:bg-mint",
};

const sizes = {
  md: "size-11 [&_svg]:size-5",
  sm: "size-8 [&_svg]:size-4.5",
};

export function IconButton({
  icon: Icon,
  label,
  shape = "square",
  appearance = "outlined",
  size = "md",
  pressed,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cx(
        "inline-flex shrink-0 cursor-pointer items-center justify-center text-ink",
        appearances[appearance],
        sizes[size],
        shape === "square" ? "rounded-md" : "rounded-full",
        focusRing,
        pressable,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden strokeWidth={1.75} />
    </button>
  );
}
