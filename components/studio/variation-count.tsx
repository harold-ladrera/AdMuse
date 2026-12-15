import { ChoiceGroup } from "@/components/ui/choice-group";
import { MIN_VARIATIONS } from "@/lib/entitlements";
import { PLANS } from "@/lib/plans";

type VariationCountProps = {
  /** The most the open workspace's plan allows. Larger choices show, but are off. */
  max: number;
  value: number;
  onChange: (count: number) => void;
  disabled?: boolean;
};

const COUNTS = Array.from({ length: PLANS.pro.variations - MIN_VARIATIONS + 1 }, (_, index) => MIN_VARIATIONS + index);

/** How many ads the next prompt makes. */
export function VariationCount({ max, value, onChange, disabled }: VariationCountProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h3 className="font-mono text-label uppercase text-ink-muted">Variations</h3>
      <ChoiceGroup
        name="count"
        label="Variations"
        options={COUNTS.map((count) => ({
          value: String(count),
          label: String(count),
          disabled: count > max,
          note: count > max ? PLANS.pro.name : undefined,
        }))}
        value={String(value)}
        onChange={(next) => onChange(Number(next))}
        disabled={disabled}
      />
    </div>
  );
}
