"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "./cx";
import { IconButton } from "./icon-button";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  /** Accessible name of the panel. */
  label: string;
  children: ReactNode;
  className?: string;
};

/**
 * A panel that slides in from the left over a dimmed page, such as the chat
 * list on phones. A native modal dialog, so focus stays inside and Esc closes
 * it. A click on the dimmed area closes it too.
 */
export function Sheet({ open, onClose, label, children, className }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cx(
        // overflow-visible, so a menu opened inside can be wider than the panel. The content scrolls by itself.
        "fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-80 max-w-[85vw] overflow-visible border-0 border-r border-line bg-surface p-0 text-ink shadow-card backdrop:bg-ink/40",
        className,
      )}
    >
      <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
        <div className="flex justify-end">
          <IconButton icon={X} label="Close" appearance="bare" size="sm" onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
