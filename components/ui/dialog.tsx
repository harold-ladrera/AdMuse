"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The buttons, the safe one first. */
  actions: ReactNode;
  /** While something runs, Esc and a click outside don't close it. */
  busy?: boolean;
};

/** A question in the middle of a dimmed page. A native modal dialog, so focus stays inside and Esc closes it. */
export function Dialog({ open, onClose, title, children, actions, busy = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Only its own Esc, not one from a dialog opened inside it.
        if (busy && event.target === event.currentTarget) event.preventDefault();
      }}
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "m-auto w-120 max-w-[calc(100vw-2rem)] overflow-visible rounded-xl border border-line bg-surface p-0 text-ink shadow-card backdrop:bg-ink/40",
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col gap-6 overflow-y-auto p-6">
          <h2 id={titleId} className="font-display text-h2 text-ink">
            {title}
          </h2>
          <div className="flex flex-col gap-4 text-body text-ink-muted">{children}</div>
          <div className="flex flex-wrap justify-end gap-3">{actions}</div>
        </div>
      )}
    </dialog>
  );
}
