import type { ComponentProps } from "react";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cx } from "@/components/ui/cx";

/** One of the studio's three framed panels: chats, conversation, preview. */
export function StudioPanel({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx(
        "relative flex min-h-0 min-w-0 flex-col rounded-xl border border-line bg-surface px-4 pt-6 pb-10 shadow-card sm:px-6",
        className,
      )}
      {...props}
    >
      <div aria-hidden className="pointer-events-none absolute inset-3">
        <CornerFrame size="sm" className="size-full" />
      </div>
      {children}
    </section>
  );
}
