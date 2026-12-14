import { cx } from "./cx";

// A fixed pattern of bar widths and gaps, so every render matches.
const PATTERN = [1, 1, 2, 1, 1, 3, 1, 1, 1, 2, 2, 1, 1, 1, 3, 1, 2, 1, 1, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 1];

type BarcodeProps = {
  orientation?: "horizontal" | "vertical";
  className?: string;
};

/** A decorative barcode. Set its size with className. */
export function Barcode({ orientation = "horizontal", className }: BarcodeProps) {
  let offset = 0;
  const bars = PATTERN.map((width, i) => {
    const bar = { at: offset, width, ink: i % 2 === 0 };
    offset += width;
    return bar;
  }).filter((bar) => bar.ink);
  const length = offset;
  const vertical = orientation === "vertical";

  return (
    <svg
      aria-hidden
      viewBox={vertical ? `0 0 10 ${length}` : `0 0 ${length} 10`}
      preserveAspectRatio="none"
      className={cx("text-ink-subtle", className)}
      fill="currentColor"
    >
      {bars.map((bar) =>
        vertical ? (
          <rect key={bar.at} x={0} y={bar.at} width={10} height={bar.width * 0.6} />
        ) : (
          <rect key={bar.at} x={bar.at} y={0} width={bar.width * 0.6} height={10} />
        ),
      )}
    </svg>
  );
}
