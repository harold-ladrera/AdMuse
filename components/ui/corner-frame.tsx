import type { ReactNode } from "react";
import { cx } from "./cx";

type CornerFrameProps = {
  children?: ReactNode;
  className?: string;
  /** Length of each bracket arm. */
  size?: "sm" | "md";
};

const corner = "pointer-events-none absolute border-ink";
const sizes = { sm: "size-6", md: "size-9" };

/** Four camera-style corner brackets around the content. Decorative. */
export function CornerFrame({ children, className, size = "md" }: CornerFrameProps) {
  const s = sizes[size];
  return (
    <div className={cx("relative", className)}>
      <span aria-hidden className={cx(corner, s, "top-0 left-0 rounded-tl-md border-t-2 border-l-2")} />
      <span aria-hidden className={cx(corner, s, "top-0 right-0 rounded-tr-md border-t-2 border-r-2")} />
      <span aria-hidden className={cx(corner, s, "bottom-0 left-0 rounded-bl-md border-b-2 border-l-2")} />
      <span aria-hidden className={cx(corner, s, "right-0 bottom-0 rounded-br-md border-r-2 border-b-2")} />
      {children}
    </div>
  );
}
