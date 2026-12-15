"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { MediaPicker } from "@/components/ui/media-picker";
import { Sheet } from "@/components/ui/sheet";

const RATIOS = [
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "16:9", label: "16:9" },
];

const RATIOS_WITH_COST = [
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "16:9", label: "16:9", note: "1 generation", disabled: true },
];

export function RatioCostDemo() {
  const [ratio, setRatio] = useState("1:1");
  return (
    <ChoiceGroup name="ratio-cost" label="Aspect ratio" options={RATIOS_WITH_COST} value={ratio} onChange={setRatio} />
  );
}

export function SheetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Open sheet
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Sample sheet">
        <p className="text-body">A panel from the left. Esc, the close button or the dimmed area closes it.</p>
      </Sheet>
    </>
  );
}

export function RatioDemo({ disabled = false }: { disabled?: boolean }) {
  const [ratio, setRatio] = useState("1:1");
  return (
    <ChoiceGroup
      name={disabled ? "ratio-disabled" : "ratio"}
      label="Aspect ratio"
      options={RATIOS}
      value={ratio}
      onChange={setRatio}
      disabled={disabled}
    />
  );
}

const IMAGES = [
  { value: "perfume", src: "/design-system/perfume.png", alt: "Placeholder: perfume bottle" },
  { value: "lily", src: "/design-system/lily.png", alt: "Placeholder: white lily" },
  { value: "silk", src: "/design-system/silk.png", alt: "Placeholder: white silk" },
];

export function PickerDemo() {
  const [chosen, setChosen] = useState("perfume");
  return (
    <MediaPicker
      name="variation"
      label="Variation"
      items={IMAGES}
      value={chosen}
      onChange={setChosen}
      sizes="112px"
      frameClassName="size-28"
    />
  );
}
