"use client";

import { Crop, Download, ImageIcon, LoaderCircle, Pencil, RotateCcw, TriangleAlert, Type, Clock, type LucideIcon } from "lucide-react";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonClasses } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { cx, focusRing } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import type { Variation } from "@/lib/data/studio-types";
import type { Headline } from "@/lib/headline";
import { FREE_MAX_SIDE, PLANS } from "@/lib/plans";
import { HeadlineForm } from "./headline-form";
import { VariationStrip } from "./variation-strip";

export type Ratio = "original" | "1:1" | "4:5" | "16:9";

const RATIOS = [
  { value: "original", label: "Original" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
];

/** The row that is open under the preview. */
export type PreviewTool = "headline" | "resize";

/** What the preview shows when no variation is done yet. */
export type PreviewState = "empty" | "queued" | "running" | "failed";

type PreviewPanelProps = {
  /** The chat's ads, without their 16 by 9 images. */
  variations: Variation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  ratio: Ratio;
  onRatioChange: (ratio: Ratio) => void;
  /** The selected ad's 16 by 9 image, once someone asked for it. */
  wide?: Variation | null;
  onExtend?: () => void;
  extending?: boolean;
  onRetryWide?: () => void;
  /** Headline needs it. */
  onSaveHeadline?: (headline: Headline) => Promise<boolean>;
  savingHeadline?: boolean;
  tool?: PreviewTool | null;
  onToggleTool?: (tool: PreviewTool) => void;
  /** Why the last headline or size didn't work. */
  error?: string | null;
  /** Used only when no variation is selected. */
  state: PreviewState;
  /** Try again for every failed ad of the latest message. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Starts an edit of the selected ad. */
  onEdit?: () => void;
  canEdit?: boolean;
  /** False: downloads are small, and a line says so. */
  hd?: boolean;
  /** A new version of an ad is on its way. */
  changing?: boolean;
};

const IMAGE_SIZES = "(min-width: 1280px) 430px, (min-width: 768px) 45vw, 90vw";

export function PreviewPanel({
  variations,
  selectedId,
  onSelect,
  ratio,
  onRatioChange,
  wide = null,
  onExtend,
  extending = false,
  onRetryWide,
  onSaveHeadline,
  savingHeadline = false,
  tool = null,
  onToggleTool,
  error = null,
  state,
  onRetry,
  retrying,
  onEdit,
  canEdit = false,
  hd = true,
  changing = false,
}: PreviewPanelProps) {
  const done = variations.filter((v) => v.status === "succeeded").sort((a, b) => a.version - b.version);
  const selected = done.find((v) => v.id === selectedId);
  const wideView = wide?.status === "succeeded" ? wide.original : null;
  // What is on screen is what gets downloaded.
  const view = !selected ? null : ratio === "16:9" ? wideView : ratio === "original" ? selected.original : (selected.crops?.[ratio] ?? null);

  return (
    // Only this scrolls, so the panel's corner brackets stay put. It reaches the panel's sides so glows and focus rings aren't cut.
    <div className="relative -mx-4 mt-4 min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:-mx-6 sm:px-6">
      <div className="flex flex-col gap-6">
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            {selected && view ? (
              <MediaFrame
                src={view.src}
                alt={selected.headline ? `${selected.image.alt}. Headline: ${selected.headline.text}` : selected.image.alt}
                sizes={IMAGE_SIZES}
                priority
                aspectRatio={view.width / view.height}
                className="w-full"
              />
            ) : selected ? (
              <WideFrame wide={wide} onExtend={onExtend} extending={extending} canExtend={canEdit} onRetry={onRetryWide} retrying={retrying} />
            ) : (
              <PreviewPlaceholder state={state} onRetry={onRetry} retrying={retrying} />
            )}
          </div>
          <Barcode orientation="vertical" className="hidden h-50 w-3 shrink-0 sm:block" />
        </div>

        {selected && (
          <div className="-mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-caption text-ink-muted">
            <p>
              Version {selected.version}
              {ratio !== "original" && ` · ${ratio}`}
              {selected.from && (
                <>
                  {" · from "}
                  <button
                    type="button"
                    onClick={() => selected.from && onSelect(selected.from.id)}
                    className={cx("cursor-pointer rounded-sm text-ink underline underline-offset-2", focusRing)}
                  >
                    version {selected.from.version}
                  </button>
                </>
              )}
            </p>
            <p role="status" className="flex items-center gap-2">
              {changing && (
                <>
                  <LoaderCircle aria-hidden className="size-4 animate-spin text-teal-strong motion-reduce:animate-none" />
                  Making the new version
                </>
              )}
            </p>
          </div>
        )}

        {selected && onSaveHeadline && tool === "headline" && (
          <HeadlineForm key={selected.id} saved={selected.headline} onSave={onSaveHeadline} saving={savingHeadline} />
        )}
        {selected && tool === "resize" && (
          <ChoiceGroup
            name="ratio"
            label="Size"
            // Choosing 16:9 spends nothing. The button in its frame does, the first time.
            options={[...RATIOS, { value: "16:9", label: "16:9", note: wideView ? undefined : "1 generation" }]}
            value={ratio}
            onChange={(value) => onRatioChange(value as Ratio)}
          />
        )}
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}

        {done.length > 0 && (
          <VariationStrip
            name="preview-variation"
            label="Choose a version to preview"
            variations={done}
            selectedId={selected?.id ?? null}
            onSelect={onSelect}
            sizes="(min-width: 1280px) 130px, 30vw"
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" icon={Pencil} disabled={!selected || !canEdit} onClick={onEdit}>
            Edit
          </Button>
          <Button
            variant="secondary"
            icon={Type}
            disabled={!selected}
            aria-expanded={selected ? tool === "headline" : undefined}
            onClick={() => onToggleTool?.("headline")}
          >
            Headline
          </Button>
          <Button
            variant="secondary"
            icon={Crop}
            disabled={!selected}
            aria-expanded={selected ? tool === "resize" : undefined}
            onClick={() => onToggleTool?.("resize")}
          >
            Resize
          </Button>
          {view ? (
            <a
              // Cloudinary sends it as a file, so the page stays open.
              href={view.downloadSrc}
              className={buttonClasses({ variant: "action" })}
            >
              <Download aria-hidden strokeWidth={1.75} />
              Download
            </a>
          ) : (
            <Button variant="action" icon={Download} disabled>
              Download
            </Button>
          )}
        </div>
        {view && !hd && (
          <p className="-mt-3 text-right text-caption text-ink-muted">
            Up to {FREE_MAX_SIDE} px. Full size on {PLANS.pro.name} and {PLANS.team.name}.
          </p>
        )}
      </div>
    </div>
  );
}

type WideFrameProps = {
  wide: Variation | null;
  onExtend?: () => void;
  extending: boolean;
  canExtend: boolean;
  onRetry?: () => void;
  retrying?: boolean;
};

/** Stands in for the 16 by 9 image until it is made: the offer, the wait, or what went wrong. */
function WideFrame({ wide, onExtend, extending, canExtend, onRetry, retrying }: WideFrameProps) {
  const failed = wide?.status === "failed";
  const working = wide !== null && !failed;
  const Icon = failed ? TriangleAlert : working ? LoaderCircle : Crop;
  return (
    <div
      role="status"
      className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg bg-mist p-6 text-center"
    >
      <Icon
        aria-hidden
        strokeWidth={1.5}
        className={cx(
          "size-8",
          failed ? "text-danger" : working ? "animate-spin text-teal-strong motion-reduce:animate-none" : "text-ink-muted",
        )}
      />
      <p className="font-display text-h2 text-ink">
        {failed ? "This one didn't work." : working ? "Extending your ad." : "Extend this ad to 16:9"}
      </p>
      <p className="max-w-72 text-body text-ink-muted">
        {failed ? wide.reason : working ? "This usually takes 10 to 20 seconds." : "AI fills in the sides. Uses 1 generation, once for this ad."}
      </p>
      {failed ? (
        <Button variant="secondary" size="sm" icon={RotateCcw} loading={retrying} onClick={onRetry}>
          Try again
        </Button>
      ) : (
        !working && (
          <Button variant="action" size="sm" loading={extending} disabled={!canExtend && !extending} onClick={onExtend}>
            Extend to 16:9
          </Button>
        )
      )}
    </div>
  );
}

const placeholders: Record<PreviewState, { icon: LucideIcon; title: string; body?: string; spin?: boolean }> = {
  empty: { icon: ImageIcon, title: "Your ad shows here", body: "Pick a variation to preview, resize and download." },
  queued: { icon: Clock, title: "Waiting to start." },
  running: { icon: LoaderCircle, title: "Generating your ad.", body: "This usually takes 20 to 40 seconds.", spin: true },
  failed: { icon: TriangleAlert, title: "This one didn't work.", body: "You can try again, or send a new prompt." },
};

type PreviewPlaceholderProps = { state: PreviewState; onRetry?: () => void; retrying?: boolean };

export function PreviewPlaceholder({ state, onRetry, retrying }: PreviewPlaceholderProps) {
  const look = placeholders[state];
  const Icon = look.icon;
  return (
    <div
      role="status"
      className={cx(
        "flex aspect-4/5 w-full flex-col items-center justify-center gap-3 rounded-lg bg-mist p-6 text-center",
        state === "running" && "animate-pulse motion-reduce:animate-none",
      )}
    >
      <Icon
        aria-hidden
        strokeWidth={1.5}
        className={cx(
          "size-10",
          state === "failed" ? "text-danger" : state === "running" ? "text-teal-strong" : "text-ink-muted",
          look.spin && "animate-spin motion-reduce:animate-none",
        )}
      />
      <p className="font-display text-h2 text-ink">{look.title}</p>
      {/* The failed text offers a retry, so it needs one. */}
      {look.body && (state !== "failed" || onRetry) && <p className="max-w-60 text-body text-ink-muted">{look.body}</p>}
      {state === "failed" && onRetry && (
        <Button variant="secondary" size="sm" icon={RotateCcw} loading={retrying} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
