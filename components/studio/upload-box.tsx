"use client";

import { LoaderCircle, Trash2, Upload } from "lucide-react";
import { useId, useState, type RefObject } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { MediaFrame } from "@/components/ui/media-frame";
import { PHOTO_TYPES, type PickedPhoto } from "./use-photo-upload";

const STATUS_TEXT: Record<PickedPhoto["status"], string> = {
  uploading: "Uploading…",
  uploaded: "Uploaded",
  failed: "Not uploaded",
};

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

type UploadBoxProps = {
  photo: PickedPhoto | null;
  error: string | null;
  onPick: (file: File | undefined) => void;
  onRemove: () => void;
  onRetry: () => void;
  /** Lets the composer's attach button open the same picker. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Locks the photo while the chat is being saved. */
  disabled: boolean;
};

/** Pick or drop the product photo, and see how its upload is going. */
export function UploadBox({ photo, error, onPick, onRemove, onRetry, inputRef, disabled }: UploadBoxProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [dragging, setDragging] = useState(false);

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      type="file"
      accept={PHOTO_TYPES.join(",")}
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className="sr-only"
      onChange={(event) => {
        onPick(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      {photo ? (
        <div className="flex items-center gap-4 rounded-lg border border-line-soft bg-surface p-3">
          <MediaFrame src={photo.previewUrl} alt="Your product photo" sizes="96px" className="size-24 shrink-0" />
          {/* On phones the buttons go under the name. */}
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-body font-medium text-ink">{photo.file.name}</p>
              <p role="status" className="flex flex-wrap items-center gap-x-2 font-mono text-caption text-ink-muted">
                {formatSize(photo.file.size)} · {STATUS_TEXT[photo.status]}
                {photo.status === "uploading" && (
                  <LoaderCircle
                    aria-hidden
                    className="size-4 animate-spin text-teal-strong motion-reduce:animate-none"
                  />
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              {photo.status === "failed" && photo.canRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  Try again
                </Button>
              )}
              <label
                htmlFor={inputId}
                className={buttonClasses({
                  variant: "secondary",
                  size: "sm",
                  className: cx(
                    "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-strong",
                    disabled && "pointer-events-none opacity-50",
                  ),
                })}
              >
                Replace
                {input}
              </label>
              <IconButton icon={Trash2} label="Remove photo" size="sm" disabled={disabled} onClick={onRemove} />
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            onPick(event.dataTransfer.files[0]);
          }}
          className={cx(
            "block cursor-pointer rounded-lg transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-strong",
            dragging ? "bg-mint-soft" : "bg-mist hover:bg-mint-soft",
          )}
        >
          <CornerFrame size="sm" className="flex h-50 flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-md bg-mint text-ink">
              <Upload aria-hidden strokeWidth={1.75} className="size-6" />
            </span>
            <span className="font-display text-body font-bold text-ink">Upload product photo</span>
            <span className="text-caption text-ink-muted">JPG, PNG or WebP, up to 10 MB. Click or drop it here.</span>
          </CornerFrame>
          {input}
        </label>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
