"use client";

import { Crop, Download, ImageIcon, LoaderCircle, Pencil, RotateCcw, TriangleAlert, Clock, type LucideIcon } from "lucide-react";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonClasses } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { cx, focusRing } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import type { Variation } from "@/lib/data/studio-types";
import { VariationStrip } from "./variation-strip";

export type Ratio = "original" | "1:1" | "4:5";

const RATIOS = [
  { value: "original", label: "Original" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  // A paid generative fill (1 generation), built with jobs.
  { value: "16:9", label: "16:9", note: "1 credit", disabled: true },
];

const ratioValues: Record<Exclude<Ratio, "original">, number> = { "1:1": 1, "4:5": 4 / 5 };

/** What the preview shows when no variation is done yet. */
export type PreviewState = "empty" | "queued" | "running" | "failed";

type PreviewPanelProps = {
  variations: Variation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  ratio: Ratio;
  onRatioChange: (ratio: Ratio) => void;
  resizeOpen: boolean;
  onToggleResize: () => void;
  /** Used only when no variation is selected. */
  state: PreviewState;
  /** Try again for every failed ad of the latest message. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Starts an edit of the selected ad. */
  onEdit?: () => void;
  canEdit?: boolean;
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
  resizeOpen,
  onToggleResize,
  state,
  onRetry,
  retrying,
  onEdit,
  canEdit = false,
  changing = false,
}: PreviewPanelProps) {
  const done = variations.filter((v) => v.status === "succeeded").sort((a, b) => a.version - b.version);
  const selected = done.find((v) => v.id === selectedId);

  return (
    <div className="flex flex-col gap-6 pt-6">
      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          {selected ? (
            <MediaFrame
              src={selected.image.src}
              alt={selected.image.alt}
              sizes={IMAGE_SIZES}
              priority
              aspectRatio={ratio === "original" ? selected.image.width / selected.image.height : ratioValues[ratio]}
              className="w-full"
            />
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

      {selected && resizeOpen && (
        <div className="flex flex-col gap-2">
          <ChoiceGroup
            name="ratio"
            label="Size"
            options={RATIOS}
            value={ratio}
            onChange={(value) => onRatioChange(value as Ratio)}
          />
          <p className="text-caption text-ink-muted">Preview only. Downloads stay at the original size for now.</p>
        </div>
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

      {/* Wraps when the three don't fit (phones, tablets); each grows to fill its row. */}
      <div className="flex flex-wrap gap-3 *:flex-1">
        <Button variant="secondary" icon={Pencil} disabled={!selected || !canEdit} onClick={onEdit}>
          Edit
        </Button>
        <Button
          variant="secondary"
          icon={Crop}
          disabled={!selected}
          aria-expanded={selected ? resizeOpen : undefined}
          onClick={onToggleResize}
        >
          Resize
        </Button>
        {selected ? (
          <a
            // Cloudinary sends it as a file, so the page stays open.
            href={selected.downloadSrc}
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
      {look.body && <p className="max-w-60 text-body text-ink-muted">{look.body}</p>}
      {state === "failed" && onRetry && (
        <Button variant="secondary" size="sm" icon={RotateCcw} loading={retrying} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
