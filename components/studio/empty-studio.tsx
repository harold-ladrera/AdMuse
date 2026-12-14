"use client";

import { Zap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Tag } from "@/components/ui/tag";
import { ChatToolbar } from "./chat-toolbar";
import { Composer, SampleModeNote } from "./composer";
import { PhoneBar } from "./phone-bar";
import { PreviewPanel } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { UploadBox } from "./upload-box";

const COUNTS = [
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
];

const IDEAS = [
  { label: "Luxury studio shot", prompt: "Luxury studio shot: soft light, marble surface, clean shadows, elegant headline." },
  { label: "Outdoor lifestyle", prompt: "Outdoor lifestyle scene: golden hour, natural setting, relaxed and warm." },
  { label: "Bold color pop", prompt: "Bold color pop: one bright background color, hard shadows, playful and modern." },
];

const noop = () => {};

/** /studio: a new chat. Product photo, number of variations and the prompt. */
export function EmptyStudio() {
  const [count, setCount] = useState("2");
  const [prompt, setPrompt] = useState("");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PhoneBar title="New chat" />
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-[575fr_490fr]">
        <StudioPanel aria-label="New chat">
          <div className="-mr-3 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pt-6 pr-3">
            <Tag variant="accent" icon={Zap} className="self-start">
              AI product ad generator
            </Tag>

            <div className="flex flex-col gap-2">
              <h2 className="font-display text-h2 text-ink">Start with your product.</h2>
              <p className="text-body text-ink-muted">
                Upload a photo, describe the ad, and get 2 to 4 variations to choose from.
              </p>
            </div>

            <UploadBox />

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h3 className="font-mono text-label uppercase text-ink-muted">Variations</h3>
              <ChoiceGroup name="count" label="Variations" options={COUNTS} value={count} onChange={setCount} />
              <p className="text-caption text-ink-muted">1 credit each</p>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-label uppercase text-ink-muted">Ideas</h3>
              <div className="flex flex-wrap gap-2">
                {IDEAS.map((idea) => (
                  <Button key={idea.label} variant="ghost" size="sm" onClick={() => setPrompt(idea.prompt)}>
                    {idea.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="sticky bottom-0 mt-auto -mx-2 flex flex-col gap-4 bg-surface px-2 pb-2 md:static md:pb-0">
              <Composer label="Describe your ad" placeholder="Describe your ad…" value={prompt} onChange={setPrompt} showCount />
              <ChatToolbar />
              <SampleModeNote />
            </div>
          </div>
        </StudioPanel>

        <StudioPanel aria-label="Preview" className="overflow-y-auto max-md:hidden">
          <PreviewPanel
            variations={[]}
            selectedId={null}
            onSelect={noop}
            ratio="original"
            onRatioChange={noop}
            resizeOpen={false}
            onToggleResize={noop}
            state="empty"
          />
        </StudioPanel>
      </div>
    </div>
  );
}
