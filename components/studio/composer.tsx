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
};

/**
 * The message box: attach, text, send. In sample mode attach and send are
 * disabled; typing works so the empty state's ideas and counter can be tried.
 */
export function Composer({ label, placeholder, value, onChange, showCount }: ComposerProps) {
  return (
    <div className="flex flex-col gap-1">
      <Input
        aria-label={label}
        appearance="strong"
        placeholder={placeholder}
        value={value}
        maxLength={PROMPT_MAX}
        onChange={(event) => onChange(event.target.value)}
        leading={<IconButton icon={Plus} label="Attach a photo" appearance="bare" size="sm" className="-ml-2" disabled />}
        trailing={<IconButton icon={SendHorizontal} label="Send" appearance="bare" size="sm" className="-mr-2" disabled />}
      />
      {showCount && (
        <p className="px-5 text-right font-mono text-caption text-ink-muted">
          {value.length} / {PROMPT_MAX}
        </p>
      )}
    </div>
  );
}

/** The line under the toolbar while the studio runs on sample data. */
export function SampleModeNote() {
  return <p className="text-caption text-ink-muted">Sample data. Sending and generating arrive with the database.</p>;
}
