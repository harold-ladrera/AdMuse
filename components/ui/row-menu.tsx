"use client";

import { Ellipsis, type LucideIcon } from "lucide-react";
import { useId, useRef } from "react";
import { cx, focusRing } from "./cx";
import { IconButton } from "./icon-button";

type RowMenuProps = {
  /** Accessible name, such as "More for Summer ad". */
  label: string;
  items: Array<{ label: string; icon: LucideIcon; onSelect: () => void }>;
};

/**
 * The "…" button of a list row and its small menu. A native popover, so a
 * scrolling list doesn't cut it off, and Esc or a click outside closes it.
 */
export function RowMenu({ label, items }: RowMenuProps) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);

  return (
    <>
      <IconButton
        icon={Ellipsis}
        label={label}
        appearance="bare"
        size="sm"
        popoverTarget={id}
        onClick={(event) => {
          const button = event.currentTarget.getBoundingClientRect();
          if (!menu.current) return;
          menu.current.style.top = `${button.bottom + 4}px`;
          menu.current.style.right = `${document.documentElement.clientWidth - button.right}px`;
        }}
      />
      <div
        ref={menu}
        id={id}
        popover="auto"
        className="inset-auto m-0 min-w-40 rounded-lg border border-line bg-surface p-1 text-ink shadow-card"
      >
        {items.map(({ label: text, icon: Icon, onSelect }) => (
          <button
            key={text}
            type="button"
            onClick={() => {
              menu.current?.hidePopover();
              onSelect();
            }}
            className={cx(
              "flex h-10 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-label hover:bg-mint-soft",
              focusRing,
            )}
          >
            <Icon aria-hidden strokeWidth={1.75} className="size-4.5 shrink-0" />
            {text}
          </button>
        ))}
      </div>
    </>
  );
}
