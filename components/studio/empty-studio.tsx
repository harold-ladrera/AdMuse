"use client";

import { Zap } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { startChat } from "@/app/studio/actions";
import { useTabReturn } from "@/components/account/use-tab-return";
import { WorkspaceName } from "@/components/account/workspace-name";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Tag } from "@/components/ui/tag";
import { ChatToolbar } from "./chat-toolbar";
import { Composer } from "./composer";
import { PhoneBar } from "./phone-bar";
import { PreviewPanel } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { UploadBox } from "./upload-box";
import { usePhotoUpload } from "./use-photo-upload";

const COUNTS = [
  { value: "2", label: "2" },
  // Free allows 2. The billing plan turns these on for Pro.
  { value: "3", label: "3", disabled: true },
  { value: "4", label: "4", disabled: true },
];

const IDEAS = [
  { label: "Luxury studio shot", prompt: "Luxury studio shot: soft light, marble surface, clean shadows, elegant headline." },
  { label: "Outdoor lifestyle", prompt: "Outdoor lifestyle scene: golden hour, natural setting, relaxed and warm." },
  { label: "Bold color pop", prompt: "Bold color pop: one bright background color, hard shadows, playful and modern." },
];

const noop = () => {};

type EmptyStudioProps = {
  /** Where the chat will be saved. The server refuses it if the session has moved on. */
  workspaceId: string;
  inTeam: boolean;
};

/** /studio: a new chat. Product photo, number of variations and the prompt. */
export function EmptyStudio({ workspaceId, inTeam }: EmptyStudioProps) {
  const [count, setCount] = useState("2");
  const [prompt, setPrompt] = useState("");
  const { photo, error: photoError, pick, clear, retry } = usePhotoUpload();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  // Puts this tab's team back in the session, so Generate works after using another tab.
  useTabReturn(noop);

  // Next.js keeps this page mounted but hidden after it opens the new chat,
  // which runs effect cleanups. Empty the form then, so New chat starts fresh.
  const saved = useRef(false);
  const resetForm = useRef(() => {});
  useEffect(() => {
    resetForm.current = () => {
      clear();
      setPrompt("");
      setCount("2");
    };
  });
  useEffect(
    () => () => {
      if (!saved.current) return;
      saved.current = false;
      resetForm.current();
    },
    [],
  );

  const uploadId = photo?.uploadId ?? null;
  const ready = uploadId !== null && prompt.trim().length > 0;

  function generate() {
    if (!uploadId || !ready || saving) return;
    setSaveError(null);
    startSaving(async () => {
      saved.current = true;
      try {
        const result = await startChat({ workspaceId, uploadId, prompt });
        saved.current = false;
        setSaveError(result.error);
      } catch (error) {
        // Opening the saved chat arrives here as a redirect.
        unstable_rethrow(error);
        saved.current = false;
        setSaveError("We couldn't save your chat. Try again in a moment.");
      }
    });
  }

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
                Upload a photo, describe the ad, and get 2 variations to choose from.
              </p>
              {inTeam && (
                <p className="text-body text-ink-muted">
                  Everyone in <WorkspaceName /> can see this chat.
                </p>
              )}
            </div>

            <UploadBox
              photo={photo}
              error={photoError}
              onPick={pick}
              onRemove={clear}
              onRetry={retry}
              inputRef={fileInput}
              disabled={saving}
            />

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h3 className="font-mono text-label uppercase text-ink-muted">Variations</h3>
              <ChoiceGroup name="count" label="Variations" options={COUNTS} value={count} onChange={setCount} />
              <p className="text-caption text-ink-muted">No credits used yet</p>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-label uppercase text-ink-muted">Ideas</h3>
              <div className="flex flex-wrap gap-2">
                {IDEAS.map((idea) => (
                  <Button key={idea.label} variant="ghost" size="sm" disabled={saving} onClick={() => setPrompt(idea.prompt)}>
                    {idea.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="sticky bottom-0 mt-auto -mx-2 flex flex-col gap-4 bg-surface px-2 pb-2 md:static md:pb-0">
              <Composer
                label="Describe your ad"
                placeholder="Describe your ad…"
                value={prompt}
                onChange={setPrompt}
                showCount
                onSend={generate}
                canSend={ready}
                onAttach={() => fileInput.current?.click()}
                disabled={saving}
              />
              <ChatToolbar onGenerate={generate} canGenerate={ready} generating={saving} />
              {saveError ? (
                <p role="alert" className="text-caption text-danger">
                  {saveError}
                </p>
              ) : (
                <p className="text-caption text-ink-muted">
                  Makes 2 ads from your photo. It usually takes 20 to 40 seconds.
                </p>
              )}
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
