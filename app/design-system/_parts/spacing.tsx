import { Card } from "@/components/ui/card";

// The design draws each step larger than its value so the squares read at a
// glance; these sizes match the drawing, the labels give the real values.
const STEPS = [
  { value: 8, square: "size-4.5" },
  { value: 16, square: "size-7" },
  { value: 24, square: "size-10" },
  { value: 32, square: "size-13" },
  { value: 48, square: "size-19" },
];

export function Spacing() {
  return (
    <Card
      title={
        <>
          Spacing <span className="font-mono text-body font-normal">(8pt system)</span>
        </>
      }
    >
      <ul className="flex items-end justify-between gap-4 px-2">
        {STEPS.map((step) => (
          <li key={step.value} className="flex flex-col items-center gap-4">
            <span aria-hidden className={`${step.square} rounded-md bg-mint`} />
            <span className="text-body">{step.value}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
