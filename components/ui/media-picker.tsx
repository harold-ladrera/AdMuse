"use client";

import { cx } from "./cx";
import { MediaFrame } from "./media-frame";

type Item = { value: string; src: string; alt: string };

type MediaPickerProps = {
  name: string;
  label: string;
  items: Item[];
  value: string;
  onChange: (value: string) => void;
  sizes: string;
  /** Size or aspect for each frame, such as "aspect-square w-28". */
  frameClassName?: string;
  className?: string;
};

/** A row of images where one is chosen, such as variations of an ad. */
export function MediaPicker({
  name,
  label,
  items,
  value,
  onChange,
  sizes,
  frameClassName,
  className,
}: MediaPickerProps) {
  return (
    <fieldset className={cx("flex flex-wrap gap-4", className)}>
      <legend className="sr-only">{label}</legend>
      {items.map((item) => (
        <label
          key={item.value}
          className="cursor-pointer rounded-lg transition-transform duration-150 hover:-translate-y-0.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-teal-strong"
        >
          <input
            type="radio"
            name={name}
            value={item.value}
            checked={value === item.value}
            onChange={() => onChange(item.value)}
            className="sr-only"
          />
          <MediaFrame
            src={item.src}
            alt={item.alt}
            sizes={sizes}
            selected={value === item.value}
            className={frameClassName}
          />
        </label>
      ))}
    </fieldset>
  );
}
