import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";

// Hex values are labels here; the swatch color comes from the token class.
const COLORS = [
  { name: "Cream", hex: "#FAF6ED", swatch: "bg-cream border border-line" },
  { name: "Ink", hex: "#0B0F1A", swatch: "bg-ink" },
  { name: "Mint", hex: "#CDEFE4", swatch: "bg-mint" },
  { name: "Teal", hex: "#6ECFC0", swatch: "bg-teal" },
  { name: "Yellow", hex: "#FFD45C", swatch: "bg-yellow" },
];

export function Palette() {
  return (
    <Card title="Color palette">
      <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5">
        {COLORS.map((color) => (
          <li key={color.name} className="flex flex-col gap-2">
            <span aria-hidden className={cx("h-20 rounded-lg", color.swatch)} />
            <span className="px-2">
              <span className="block text-body font-semibold">{color.name}</span>
              <span className="block font-mono text-label text-ink-muted">{color.hex}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
