import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx, focusRing, pressable } from "./cx";

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  /** Accessible name; icon-only buttons need one. */
  label: string;
  /** square: tool buttons. round: header buttons like the bell. */
  shape?: "square" | "round";
  /** For toggles such as Favorite. Renders aria-pressed and a mint fill. */
  pressed?: boolean;
};

export function IconButton({
  icon: Icon,
  label,
  shape = "square",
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
        "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center border border-line-soft bg-surface text-ink shadow-control hover:border-line hover:bg-mint-soft aria-pressed:border-teal aria-pressed:bg-mint [&_svg]:size-5",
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
