"use client";

import { Plus, SendHorizontal } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";

export const PROMPT_MAX = 500;

type ComposerProps = {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** Shows "12 / 500" under the field. */
  showCount?: boolean;
  /** Send and Enter. Without it the composer only takes text. */
  onSend?: () => void;
  canSend?: boolean;
  /** Opens the file picker. */
  onAttach?: () => void;
  /** Locks everything while a message is being saved. */
  disabled?: boolean;
};

/** The message box: attach, text, send. */
export function Composer({
  label,
  placeholder,
  value,
  onChange,
  showCount,
  onSend,
  canSend = false,
  onAttach,
  disabled = false,
}: ComposerProps) {
  const sendable = Boolean(onSend) && canSend && !disabled;
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (sendable) onSend?.();
      }}
    >
      <Input
        aria-label={label}
        appearance="strong"
        placeholder={placeholder}
        value={value}
        maxLength={PROMPT_MAX}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        leading={<IconButton icon={Plus} label="Attach a photo" appearance="bare" size="sm" className="-ml-2" disabled={!onAttach || disabled} onClick={onAttach} />}
        trailing={<IconButton type="submit" icon={SendHorizontal} label="Send" appearance="bare" size="sm" className="-mr-2" disabled={!sendable} />}
      />
      {showCount && (
        <p className="px-5 text-right font-mono text-caption text-ink-muted">
          {value.length} / {PROMPT_MAX}
        </p>
      )}
    </form>
  );
}

/** The line under the toolbar of an existing chat, which can't be continued yet. */
export function ReadOnlyNote() {
  return <p className="text-caption text-ink-muted">Sending and generating aren&apos;t built yet.</p>;
}
