"use client";

import { Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { editAd, extendAd, retryVariation, saveHeadline, selectAd, sendPrompt, type ActionResult } from "@/app/studio/actions";
import { useTabReturn } from "@/components/account/use-tab-return";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { Tag } from "@/components/ui/tag";
import { EDITS, type EditAction } from "@/lib/actions/edits";
import type { ChatDetail, Message as MessageData, Usage, Variation } from "@/lib/data/studio-types";
import { MIN_VARIATIONS } from "@/lib/entitlements";
import type { Headline } from "@/lib/headline";
import { ChatToolbar } from "./chat-toolbar";
import { Composer, PROMPT_MAX } from "./composer";
import { GenerationsNote } from "./generations-note";
import { Message, type Sender } from "./message";
import { PhoneBar, type PhoneView } from "./phone-bar";
import { PreviewPanel, type PreviewState, type PreviewTool, type Ratio } from "./preview-panel";
import { StudioPanel } from "./studio-panel";
import { TeamNeedsPlan } from "./team-needs-plan";
import { isLive, useLiveVariations } from "./use-live-variations";
import { VariationCount } from "./variation-count";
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

type ChatWorkspaceProps = {
  chat: WorkspaceChat;
  inTeam: boolean;
  usage: Usage;
  maxVariations: number;
  /** The plan shows ads at full size. */
  hd: boolean;
  /** Opens checkout. Empty when there is nothing to buy, or the user may not. */
  upgrade: ReactNode;
};

/**
 * One chat: the conversation and the preview. Holds the presentation state
 * the two share: the chosen variation, the size, and the phone view.
 */
export function ChatWorkspace({ chat, inTeam, usage, maxVariations, hd, upgrade }: ChatWorkspaceProps) {
  const router = useRouter();
  useTabReturn(() => {
    // Shows what teammates sent while this tab was away.
    if (inTeam) router.refresh();
  });

  const messages = useLiveVariations(chat.messages);
  const allVariations = messages.flatMap((m) => m.variations);
  // A 16 by 9 image is a size of its ad, so it never counts as an ad here.
  const ads = allVariations.filter((v) => !v.wideOf);
  const firstDone = ads.find((v) => v.status === "succeeded")?.id ?? null;
  const latestMessage = messages.findLast((m) => m.variations.some((v) => !v.wideOf));
  const latest = latestMessage?.variations ?? [];
  const generating = allVariations.some(isLive);

  // A failed ad gives its generation back, and an ad may have been made by a teammate.
  const wasGenerating = useRef(generating);
  useEffect(() => {
    if (wasGenerating.current && !generating) router.refresh();
    wasGenerating.current = generating;
  }, [generating, router]);

  // The ad the latest reply changes. It stays in the preview until its new version is done.
  const changesAdId = latestMessage?.changesAdId ?? null;

  // Null while new ads are on their way: the preview waits for the first one.
  const [selectedId, setSelectedId] = useState(
    latest.some(isLive) && !changesAdId ? null : (chat.selectedVariationId ?? firstDone),
  );
  const [followedId, setFollowedId] = useState(latestMessage?.id);
  const latestDone = latest.find((v) => v.status === "succeeded")?.id ?? null;
  const [ratio, setRatio] = useState<Ratio>("original");
  // The last finished ad we saw, so a new version is shown once and going back to its source works.
  const [seenDone, setSeenDone] = useState(latestDone);
  if (latestDone !== seenDone) {
    setSeenDone(latestDone);
    // The server makes the same choice when it saves the version.
    if (latestDone !== null && changesAdId !== null && selectedId === changesAdId) {
      setSelectedId(latestDone);
      // It has no 16 by 9 image yet, and that offer would hide the new version.
      if (ratio === "16:9") setRatio("original");
    }
  }
  if (latestMessage && latestMessage.id !== followedId) {
    setFollowedId(latestMessage.id);
    if (!changesAdId) {
      setSelectedId(null);
      if (ratio === "16:9") setRatio("original");
    }
  } else if (selectedId === null && latestDone !== null) {
    setSelectedId(latestDone);
  }
  const wide = allVariations.findLast((v) => v.wideOf !== null && v.wideOf === selectedId) ?? null;
  const [tool, setTool] = useState<PreviewTool | null>(null);
  const [view, setView] = useState<PhoneView>("chat");
  const [draft, setDraft] = useState("");
  const [pill, setPill] = useState<EditAction | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = ads.find((v) => v.id === selectedId && v.status === "succeeded");
  const source = selected?.status === "succeeded" ? selected : null;
  // Without an ad to change there is only Generate.
  const mode = source ? pill : null;
  const promptMax = mode ? EDITS[mode].promptMax : PROMPT_MAX;
  const needsPlan = usage.plan === "unpaid_team";
  const [chosenCount, setCount] = useState(MIN_VARIATIONS);
  // A plan can end while the chat is open.
  const count = Math.min(chosenCount, maxVariations);
  const cost = mode ? EDITS[mode].cost : count;
  const [actionError, setActionError] = useState<string | null>(null);
  // Shown in the preview, because phones show only one of the two panels.
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const [retrying, startRetrying] = useTransition();
  const [extending, startExtending] = useTransition();
  const [savingHeadline, startSavingHeadline] = useTransition();
  // Kept until the send succeeds, so sending the same text again can't make the ads twice.
  const requestId = useRef<string | null>(null);

  async function run(action: () => Promise<ActionResult>, showError = setActionError): Promise<boolean> {
    try {
      const result = await action();
      if (!result.ok) showError(result.error);
      return result.ok;
    } catch {
      showError("We couldn't reach AdMuse. Try again in a moment.");
      return false;
    }
  }

  const canSend = draft.trim().length > 0 && draft.length <= promptMax && !generating && cost <= usage.remaining;

  function send() {
    if (!canSend || sending) return;
    setActionError(null);
    const id = (requestId.current ??= crypto.randomUUID());
    const request = { chatId: chat.id, requestId: id, prompt: draft };
    const submit = () => (mode && source ? editAd({ ...request, action: mode, adId: source.id }) : sendPrompt({ ...request, count }));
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

  function retry(ids: string[], showError = setActionError) {
    if (retrying) return;
    showError(null);
    // The preview follows a new attempt of the latest ads.
    if (!changesAdId && latest.some((v) => ids.includes(v.id))) setSelectedId(null);
    startRetrying(async () => {
      for (const generationId of ids) await run(() => retryVariation({ generationId }), showError);
    });
  }

  /** Makes the ad's 16 by 9 image. Asking twice is safe: an ad gets only one. */
  function extend() {
    if (!source || extending) return;
    setPreviewError(null);
    const request = { chatId: chat.id, requestId: crypto.randomUUID(), adId: source.id };
    startExtending(async () => {
      await run(() => extendAd(request), setPreviewError);
    });
  }

  function putHeadline({ text, position }: Headline): Promise<boolean> {
    if (!source) return Promise.resolve(false);
    const adId = source.id;
    setPreviewError(null);
    return new Promise((resolve) => {
      startSavingHeadline(async () => {
        resolve(await run(() => saveHeadline({ chatId: chat.id, adId, text, position }), setPreviewError));
      });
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
    setPreviewError(null);
    // Show the ad, not the offer to extend it.
    if (ratio === "16:9" && !allVariations.some((v) => v.wideOf === id)) setRatio("original");
    void run(() => selectAd({ chatId: chat.id, adId: id }));
  }

  /** A tile in the chat. A 16 by 9 tile opens its ad in that size. */
  function select(id: string) {
    const wideOf = allVariations.find((v) => v.id === id)?.wideOf ?? null;
    choose(wideOf ?? id);
    if (wideOf) setRatio("16:9");
    else if (ratio === "16:9") setRatio("original");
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
                      selectedId={ratio === "16:9" && wide ? wide.id : selectedId}
                      onSelect={select}
                      onRetry={needsPlan ? undefined : (id) => retry([id])}
                      retrying={retrying}
                      sizes="(min-width: 1280px) 220px, 40vw"
                      className="max-w-md"
                    />
                  )}
                </Message>
              ))}
            </ol>
            {needsPlan ? (
              <TeamNeedsPlan upgrade={upgrade} />
            ) : (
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
                {!mode && maxVariations > MIN_VARIATIONS && (
                  <VariationCount
                    max={maxVariations}
                    value={count}
                    onChange={(next) => {
                      setCount(next);
                      requestId.current = null;
                    }}
                    disabled={sending}
                  />
                )}
                <ChatToolbar
                  onGenerate={send}
                  canGenerate={canSend}
                  generating={sending}
                  mode={mode}
                  onModeChange={changeMode}
                  canEdit={source !== null && !generating && !sending}
                  canResize={firstDone !== null}
                  onResize={() => {
                    setTool("resize");
                    setView("preview");
                  }}
                />
                {actionError ? (
                  <p role="alert" className="text-caption text-danger">
                    {actionError}
                  </p>
                ) : generating ? (
                  <p className="text-caption text-ink-muted">You can send again when this is done.</p>
                ) : (
                  <GenerationsNote usage={usage} cost={cost} upgrade={upgrade}>
                    {mode && source
                      ? `Makes 1 new version. Version ${source.version} stays as it is.`
                      : `Makes ${count} new ads from your product photo.`}
                  </GenerationsNote>
                )}
              </div>
            )}
          </div>
        </StudioPanel>

        <StudioPanel
          aria-label="Preview"
          className={cx("overflow-y-auto", view === "chat" && "max-md:hidden")}
        >
          <PreviewPanel
            variations={ads}
            selectedId={selectedId}
            onSelect={choose}
            ratio={ratio}
            onRatioChange={setRatio}
            wide={wide}
            onExtend={extend}
            extending={extending}
            onRetryWide={needsPlan ? undefined : () => wide && retry([wide.id], setPreviewError)}
            onSaveHeadline={putHeadline}
            savingHeadline={savingHeadline}
            tool={tool}
            onToggleTool={(next) => setTool((open) => (open === next ? null : next))}
            error={previewError}
            state={previewState(latest)}
            onRetry={needsPlan ? undefined : () => retry(latest.filter((v) => v.status === "failed").map((v) => v.id))}
            retrying={retrying}
            onEdit={() => changeMode("edit")}
            canEdit={!generating && !sending && !needsPlan}
            hd={hd}
            changing={changesAdId !== null && latest.some(isLive)}
          />
        </StudioPanel>
      </div>
    </div>
  );
}
