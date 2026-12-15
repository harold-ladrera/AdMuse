import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import type { Variation } from "@/lib/data/studio-types";
import { VariationTile } from "./variation-tile";

type VariationStripProps = {
  /** Radio group name; unique per strip on the page. */
  name: string;
  label: string;
  variations: Variation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** next/image sizes for each tile. */
  sizes: string;
  className?: string;
};

/**
 * Variations in a row of square tiles. Done ones are radios (arrow keys move
 * the choice); the rest show their state. Announces state changes politely.
 */
export function VariationStrip({ name, label, variations, selectedId, onSelect, sizes, className }: VariationStripProps) {
  return (
    <fieldset aria-live="polite" className={cx("min-w-0", className)}>
      <legend className="sr-only">{label}</legend>
      <div className={cx("grid gap-3 sm:gap-4", variations.length >= 4 ? "grid-cols-4" : "grid-cols-3")}>
        {variations.map((variation, index) =>
          variation.status === "succeeded" ? (
            <label
              key={variation.id}
              className="cursor-pointer rounded-lg transition-transform duration-150 hover:-translate-y-0.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-teal-strong"
            >
              <input
                type="radio"
                name={name}
                value={variation.id}
                checked={selectedId === variation.id}
                onChange={() => onSelect(variation.id)}
                className="sr-only"
              />
              <MediaFrame
                src={variation.image.thumbSrc}
                alt={`Variation ${index + 1}. ${variation.image.alt}`}
                sizes={sizes}
                selected={selectedId === variation.id}
                className="aspect-square w-full"
              />
            </label>
          ) : (
            <VariationTile key={variation.id} variation={variation} number={index + 1} className="aspect-square w-full" />
          ),
        )}
      </div>
    </fieldset>
  );
}
