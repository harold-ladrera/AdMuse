"use client";

import { cx, pressable } from "./cx";

type Option = {
  value: string;
  label: string;
  disabled?: boolean;
  /** Small text after the label, such as a cost. */
  note?: string;
};

type ChoiceGroupProps = {
  /** Used for the radio name and the group's accessible label. */
  name: string;
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

/**
 * A row of pills where exactly one is selected, such as an aspect ratio.
 * Native radios provide arrow-key movement and form behaviour.
 */
export function ChoiceGroup({
  name,
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: ChoiceGroupProps) {
  return (
    <fieldset disabled={disabled} className={cx("flex flex-wrap gap-3", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            "inline-flex h-8 min-w-16 cursor-pointer items-center justify-center rounded-full border px-4 font-mono text-label",
            "border-line-soft bg-surface hover:bg-mint-soft",
            "has-checked:border-mint has-checked:bg-mint",
            "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-strong",
            "has-disabled:cursor-not-allowed has-disabled:opacity-50",
            pressable,
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            disabled={option.disabled}
            className="sr-only"
          />
          {option.label}
          {option.note && <span className="ml-2 text-caption text-ink-muted">{option.note}</span>}
        </label>
      ))}
    </fieldset>
  );
}
