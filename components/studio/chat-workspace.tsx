"use client";

import { Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { editAd, retryVariation, selectAd, sendPrompt, type ActionResult } from "@/app/studio/actions";
import { useTabReturn } from "@/components/account/use-tab-return";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { Tag } from "@/components/ui/tag";
import { EDITS, type EditAction } from "@/lib/actions/edits";
import type { ChatDetail, Message as MessageData, Variation } from "@/lib/data/studio-types";
import { ChatToolbar } from "./chat-toolbar";
import { Composer, PROMPT_MAX } from "./composer";
import { Message, type Sender } from "./message";
import { PhoneBar, type PhoneView } from "./phone-bar";
import { PreviewPanel, type PreviewState, type Ratio } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { isLive, useLiveVariations } from "./use-live-variations";
import { VariationStrip } from "./variation-strip";

export type WorkspaceChat = Omit<ChatDetail, "messages"> & {
  /** sender: only in a team, on prompts. */
  messages: Array<MessageData & { timeLabel: string; sender: Sender | null }>;
};

const EDIT_PLACEHOLDERS: Record<EditAction, string> = {
  edit: "What should change?",
  background: "Describe the new background…",
  remove: "What should we remove?",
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
export function ChatWorkspace({ chat, inTeam }: { chat: WorkspaceChat; inTeam: boolean }) {
  const router = useRouter();
  useTabReturn(() => {
    // Shows what teammates sent while this tab was away.
    if (inTeam) router.refresh();
  });

  const messages = useLiveVariations(chat.messages);
  const allVariations = messages.flatMap((m) => m.variations);
  const firstDone = allVariations.find((v) => v.status === "succeeded")?.id ?? null;
  const latestMessage = messages.findLast((m) => m.variations.length > 0);
  const latest = latestMessage?.variations ?? [];
  const generating = allVariations.some(isLive);

  // The ad the latest reply changes. It stays in the preview until its new version is done.
  const changesAdId = latestMessage?.changesAdId ?? null;

  // Null while new ads are on their way: the preview waits for the first one.
  const [selectedId, setSelectedId] = useState(
    latest.some(isLive) && !changesAdId ? null : (chat.selectedVariationId ?? firstDone),
  );
  const [followedId, setFollowedId] = useState(latestMessage?.id);
  const latestDone = latest.find((v) => v.status === "succeeded")?.id ?? null;
  // The last finished ad we saw, so a new version is shown once and going back to its source works.
  const [seenDone, setSeenDone] = useState(latestDone);
  if (latestDone !== seenDone) {
    setSeenDone(latestDone);
    // The server makes the same choice when it saves the version.
    if (latestDone !== null && changesAdId !== null && selectedId === changesAdId) setSelectedId(latestDone);
  }
  if (latestMessage && latestMessage.id !== followedId) {
    setFollowedId(latestMessage.id);
    if (!changesAdId) setSelectedId(null);
  } else if (selectedId === null && latestDone !== null) {
    setSelectedId(latestDone);
  }
  const [ratio, setRatio] = useState<Ratio>("original");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [view, setView] = useState<PhoneView>("chat");
  const [draft, setDraft] = useState("");
  const [pill, setPill] = useState<EditAction | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = allVariations.find((v) => v.id === selectedId && v.status === "succeeded");
  const source = selected?.status === "succeeded" ? selected : null;
  // Without an ad to change there is only Generate.
  const mode = source ? pill : null;
  const promptMax = mode ? EDITS[mode].promptMax : PROMPT_MAX;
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

  const canSend = draft.trim().length > 0 && draft.length <= promptMax && !generating;

  function send() {
    if (!canSend || sending) return;
    setActionError(null);
    const id = (requestId.current ??= crypto.randomUUID());
    const request = { chatId: chat.id, requestId: id, prompt: draft };
    const submit = () => (mode && source ? editAd({ ...request, action: mode, adId: source.id }) : sendPrompt(request));
    startSending(async () => {
      if (!(await run(submit))) return;
      requestId.current = null;
      setDraft("");
      setPill(null);
    });
  }

  /** Turns a pill on and goes to the message box, or turns it off. */
  function changeMode(next: EditAction | null) {
    requestId.current = null;
    setActionError(null);
    // Shown first, because a hidden field can't take the focus on phones.
    flushSync(() => {
      setPill(next);
      setView("chat");
    });
    if (next) inputRef.current?.focus();
  }

  function retry(ids: string[]) {
    if (retrying) return;
    setActionError(null);
    // The preview follows a new attempt of the latest ads.
    if (!changesAdId && latest.some((v) => ids.includes(v.id))) setSelectedId(null);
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

  /** Shows an ad at once and saves it as the chat's chosen one. */
  function choose(id: string) {
    if (id === selectedId) return;
    requestId.current = null;
    setSelectedId(id);
    setActionError(null);
    void run(() => selectAd({ chatId: chat.id, adId: id }));
  }

  function select(id: string) {
    choose(id);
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
                  sender={message.sender}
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
            <div className="sticky bottom-0 -mx-2 flex flex-col gap-4 bg-surface px-2 pt-3 pb-2 md:static md:py-0">
              {mode && source && (
                <div className="flex items-center gap-3">
                  <MediaFrame src={source.image.thumbSrc} alt="" sizes="40px" radius="md" className="size-10 shrink-0" />
                  <p className="min-w-0 flex-1 text-body text-ink">Editing version {source.version}</p>
                  <Button variant="secondary" size="sm" onClick={() => changeMode(null)}>
                    Cancel
                  </Button>
                </div>
              )}
              <Composer
                label="Message"
                placeholder={mode ? EDIT_PLACEHOLDERS[mode] : "Describe your next ad…"}
                inputRef={inputRef}
                maxLength={promptMax}
                // Near the limit, and over it when a long draft meets a pill with a shorter one.
                showCount={draft.length > promptMax - 50}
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
                mode={mode}
                onModeChange={changeMode}
                canEdit={source !== null && !generating && !sending}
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
                  {generating
                    ? "You can send again when this is done."
                    : mode && source
                      ? `Makes 1 new version. Version ${source.version} stays as it is.`
                      : "Makes 2 new ads from your product photo."}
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
            onSelect={choose}
            ratio={ratio}
            onRatioChange={setRatio}
            resizeOpen={resizeOpen}
            onToggleResize={() => setResizeOpen((open) => !open)}
            state={previewState(latest)}
            onRetry={() => retry(latest.filter((v) => v.status === "failed").map((v) => v.id))}
            retrying={retrying}
            onEdit={() => changeMode("edit")}
            canEdit={!generating && !sending}
            changing={changesAdId !== null && latest.some(isLive)}
          />
        </StudioPanel>
      </div>
    </div>
  );
}
