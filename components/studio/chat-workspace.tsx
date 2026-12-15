"use client";

import { Zap } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { retryVariation, sendPrompt, type ActionResult } from "@/app/studio/actions";
import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { Tag } from "@/components/ui/tag";
import type { ChatDetail, Message as MessageData, Variation } from "@/lib/data/studio-types";
import { ChatToolbar } from "./chat-toolbar";
import { Composer } from "./composer";
import { Message } from "./message";
import { PhoneBar, type PhoneView } from "./phone-bar";
import { PreviewPanel, type PreviewState, type Ratio } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { isLive, useLiveVariations } from "./use-live-variations";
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
  const messages = useLiveVariations(chat.messages);
  const allVariations = messages.flatMap((m) => m.variations);
  const firstDone = allVariations.find((v) => v.status === "succeeded")?.id ?? null;
  const latestMessage = messages.findLast((m) => m.variations.length > 0);
  const latest = latestMessage?.variations ?? [];
  const generating = allVariations.some(isLive);

  // Null while new ads are on their way: the preview waits for the first one.
  const [selectedId, setSelectedId] = useState(latest.some(isLive) ? null : (chat.selectedVariationId ?? firstDone));
  const [followedId, setFollowedId] = useState(latestMessage?.id);
  const latestDone = latest.find((v) => v.status === "succeeded")?.id ?? null;
  if (latestMessage && latestMessage.id !== followedId) {
    setFollowedId(latestMessage.id);
    setSelectedId(null);
  } else if (selectedId === null && latestDone !== null) {
    setSelectedId(latestDone);
  }
  const [ratio, setRatio] = useState<Ratio>("original");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [view, setView] = useState<PhoneView>("chat");
  const [draft, setDraft] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const [retrying, startRetrying] = useTransition();
  // Kept until the send succeeds, so sending the same text again can't make the ads twice.
  const requestId = useRef<string | null>(null);

  async function run(action: () => Promise<ActionResult>): Promise<boolean> {
    try {
      const result = await action();
      if (!result.ok) setActionError(result.error);
      return result.ok;
    } catch {
      setActionError("We couldn't reach AdMuse. Try again in a moment.");
      return false;
    }
  }

  const canSend = draft.trim().length > 0 && !generating;

  function send() {
    if (!canSend || sending) return;
    setActionError(null);
    const id = (requestId.current ??= crypto.randomUUID());
    startSending(async () => {
      if (!(await run(() => sendPrompt({ chatId: chat.id, requestId: id, prompt: draft })))) return;
      requestId.current = null;
      setDraft("");
    });
  }

  function retry(ids: string[]) {
    if (retrying) return;
    setActionError(null);
    // The preview follows a new attempt of the latest ads.
    if (latest.some((v) => ids.includes(v.id))) setSelectedId(null);
    startRetrying(async () => {
      for (const generationId of ids) await run(() => retryVariation({ generationId }));
    });
  }

  // Stay at the newest message. The list is `relative`, or its hidden radios stretch the page.
  const listRef = useRef<HTMLOListElement>(null);
  const shownCount = useRef(messages.length);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
    // On phones the page scrolls, not the list. Move it only for a message that was just sent.
    if (messages.length > shownCount.current) list.lastElementChild?.scrollIntoView({ block: "center" });
    shownCount.current = messages.length;
  }, [chat.id, messages.length]);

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
            <ol ref={listRef} aria-label="Messages" className="relative -mr-3 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-3">
              {messages.map((message) => (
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
                      onRetry={(id) => retry([id])}
                      retrying={retrying}
                      sizes="(min-width: 1280px) 220px, 40vw"
                      className="max-w-md"
                    />
                  )}
                </Message>
              ))}
            </ol>
            <div className="sticky bottom-0 -mx-2 flex flex-col gap-4 bg-surface px-2 pb-2 md:static md:pb-0">
              <Composer
                label="Message"
                placeholder="Describe your next ad…"
                value={draft}
                onChange={(text) => {
                  setDraft(text);
                  requestId.current = null;
                }}
                onSend={send}
                canSend={canSend}
                disabled={sending}
              />
              <ChatToolbar
                onGenerate={send}
                canGenerate={canSend}
                generating={sending}
                canResize={firstDone !== null}
                onResize={() => {
                  setResizeOpen(true);
                  setView("preview");
                }}
              />
              {actionError ? (
                <p role="alert" className="text-caption text-danger">
                  {actionError}
                </p>
              ) : (
                <p className="text-caption text-ink-muted">
                  {generating ? "You can send again when these ads are done." : "Makes 2 new ads from your product photo."}
                </p>
              )}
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
            onRetry={() => retry(latest.filter((v) => v.status === "failed").map((v) => v.id))}
            retrying={retrying}
          />
        </StudioPanel>
      </div>
    </div>
  );
}
