"use client";

import { useState } from "react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { MediaPicker } from "@/components/ui/media-picker";

const RATIOS = [
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "16:9", label: "16:9" },
];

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
