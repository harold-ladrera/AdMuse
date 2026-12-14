import { cx } from "./cx";

// A fixed pattern of bar widths and gaps, so every render matches.
const BASE = [1, 1, 2, 1, 1, 3, 1, 1, 1, 2, 2, 1, 1, 1, 3, 1, 2, 1, 1, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 1];
const PATTERN = [...BASE, ...BASE, ...BASE];

// Where each inked bar starts, computed once. Even entries are bars, odd are gaps.
const STARTS = PATTERN.map((_, i) => PATTERN.slice(0, i).reduce((sum, w) => sum + w, 0));
const BARS = PATTERN.map((width, i) => ({ at: STARTS[i], width })).filter((_, i) => i % 2 === 0);
const LENGTH = PATTERN.reduce((sum, w) => sum + w, 0);

type BarcodeProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

/** A decorative barcode. Set its size with className. */
export function Barcode({ orientation = "horizontal", className }: BarcodeProps) {
  const vertical = orientation === "vertical";

  return (
    <svg
      aria-hidden
      viewBox={vertical ? `0 0 10 ${LENGTH}` : `0 0 ${LENGTH} 10`}
      preserveAspectRatio="none"
      className={cx("text-ink-subtle", className)}
      fill="currentColor"
    >
      {BARS.map((bar) =>
        vertical ? (
          <rect key={bar.at} x={0} y={bar.at} width={10} height={bar.width * 0.6} />
        ) : (
          <rect key={bar.at} x={bar.at} y={0} width={bar.width * 0.6} height={10} />
        ),
      )}
    </svg>
  );
}
