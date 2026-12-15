"use client";

import { Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { Tag } from "@/components/ui/tag";
import type { ChatDetail, Message as MessageData, Variation } from "@/lib/data/studio-types";
import { ChatToolbar } from "./chat-toolbar";
import { Composer, ReadOnlyNote } from "./composer";
import { Message } from "./message";
import { PhoneBar, type PhoneView } from "./phone-bar";
import { PreviewPanel, type PreviewState, type Ratio } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { VariationStrip } from "./variation-strip";

export type WorkspaceChat = Omit<ChatDetail, "messages"> & {
  messages: Array<MessageData & { timeLabel: string }>;
};

/** What the preview shows when nothing is done, from the latest variations. */
function previewState(variations: Variation[]): PreviewState {
  if (variations.some((v) => v.status === "running")) return "running";
  if (variations.some((v) => v.status === "queued")) return "queued";
  if (variations.some((v) => v.status === "failed")) return "failed";
  return "empty";
}

/**
 * One chat: the conversation and the preview. Holds the presentation state
 * the two share: the chosen variation, the size, and the phone view.
 */
export function ChatWorkspace({ chat }: { chat: WorkspaceChat }) {
  const allVariations = chat.messages.flatMap((m) => m.variations);
  const firstDone = allVariations.find((v) => v.status === "succeeded")?.id ?? null;
  const latest = chat.messages.findLast((m) => m.variations.length > 0)?.variations ?? [];

  const [selectedId, setSelectedId] = useState(chat.selectedVariationId ?? firstDone);
  const [ratio, setRatio] = useState<Ratio>("original");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [view, setView] = useState<PhoneView>("chat");
  const [draft, setDraft] = useState("");

  // Start at the newest message.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.id]);

  function select(id: string) {
    setSelectedId(id);
    setView("preview");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PhoneBar title={chat.title} view={view} onViewChange={setView} />
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-[575fr_490fr]">
        <StudioPanel aria-label="Conversation" className={cx(view === "preview" && "max-md:hidden")}>
          <div className="flex min-h-0 flex-1 flex-col gap-6 pt-6">
            <Tag variant="accent" icon={Zap} className="self-start">
              AI product ad generator
            </Tag>
            <ol ref={listRef} aria-label="Messages" className="-mr-3 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-3">
              {chat.messages.map((message) => (
                <Message
                  key={message.id}
                  role={message.role}
                  text={message.text}
                  createdAt={message.createdAt}
                  timeLabel={message.timeLabel}
                >
                  {message.photo && (
                    <MediaFrame src={message.photo.thumbSrc} alt={message.photo.alt} sizes="128px" className="size-32" />
                  )}
                  {message.variations.length > 0 && (
                    <VariationStrip
                      name={`variation-${message.id}`}
                      label="Choose a variation"
                      variations={message.variations}
                      selectedId={selectedId}
                      onSelect={select}
                      sizes="(min-width: 1280px) 150px, 28vw"
                      className="max-w-md"
                    />
                  )}
                </Message>
              ))}
            </ol>
            <div className="sticky bottom-0 -mx-2 flex flex-col gap-4 bg-surface px-2 pb-2 md:static md:pb-0">
              <Composer label="Message" placeholder="Describe your next edit…" value={draft} onChange={setDraft} />
              <ChatToolbar
                canResize={firstDone !== null}
                onResize={() => {
                  setResizeOpen(true);
                  setView("preview");
                }}
              />
              <ReadOnlyNote />
            </div>
          </div>
        </StudioPanel>

        <StudioPanel
          aria-label="Preview"
          className={cx("overflow-y-auto", view === "chat" && "max-md:hidden")}
        >
          <PreviewPanel
            variations={allVariations}
            selectedId={selectedId}
            onSelect={setSelectedId}
            ratio={ratio}
            onRatioChange={setRatio}
            resizeOpen={resizeOpen}
            onToggleResize={() => setResizeOpen((open) => !open)}
            state={previewState(latest)}
          />
        </StudioPanel>
      </div>
    </div>
  );
}
