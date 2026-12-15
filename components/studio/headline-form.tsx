"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Input } from "@/components/ui/input";
import { canDrawHeadline, HEADLINE_MAX, tidyHeadline, type Headline, type HeadlinePosition } from "@/lib/headline";

const POSITIONS: Array<{ value: HeadlinePosition; label: string }> = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

type HeadlineFormProps = {
  /** What is on the ad now. */
  saved: Headline | null;
  /** Empty text removes the headline. True when it was saved. */
  onSave: (headline: Headline) => Promise<boolean>;
  saving: boolean;
};

/** The words drawn on the ad and where they go. Give it a `key` per ad, so each ad starts with its own. */
export function HeadlineForm({ saved, onSave, saving }: HeadlineFormProps) {
  const [text, setText] = useState(saved?.text ?? "");
  const [position, setPosition] = useState<HeadlinePosition>(saved?.position ?? "top");
  const tidy = tidyHeadline(text);
  const error = canDrawHeadline(tidy) ? undefined : "Use Latin letters, numbers and common signs. Emoji can't be drawn.";
  const changed = tidy !== (saved?.text ?? "") || (tidy !== "" && position !== saved?.position);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changed && !error && !saving) void onSave({ text: tidy, position });
  }

  async function remove() {
    if (await onSave({ text: "", position })) setText("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Input
        label="Headline"
        placeholder="Glow all night"
        maxLength={HEADLINE_MAX}
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={error}
        trailing={
          text.length > HEADLINE_MAX - 20 && (
            <span className="font-mono text-caption text-ink-muted">
              {text.length}/{HEADLINE_MAX}
            </span>
          )
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChoiceGroup
          name="headline-position"
          label="Headline position"
          options={POSITIONS}
          value={position}
          onChange={(value) => setPosition(value as HeadlinePosition)}
        />
        <div className="flex gap-3">
          {saved && (
            <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={remove}>
              Remove
            </Button>
          )}
          <Button type="submit" variant="secondary" size="sm" disabled={!changed || Boolean(error)} loading={saving}>
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}
