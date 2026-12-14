"use client";

import { Trash2, Upload } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { MediaFrame } from "@/components/ui/media-frame";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

type Picked = { url: string; name: string; size: number };

function checkFile(file: File): string | null {
  if (!TYPES.includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > MAX_BYTES) return "That photo is over 10 MB. Try a smaller one.";
  return null;
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Pick or drop the product photo. Checked here for type and size, and shown
 * from a local URL. Nothing is uploaded until the uploads plan; the server
 * will check the file again then.
 */
export function UploadBox() {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Free the local URL when the photo changes or the box goes away.
  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  function take(file: File | undefined) {
    if (!file) return;
    const problem = checkFile(file);
    setError(problem);
    setPicked(problem ? null : { url: URL.createObjectURL(file), name: file.name, size: file.size });
  }

  const input = (
    <input
      id={inputId}
      type="file"
      accept={TYPES.join(",")}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className="sr-only"
      onChange={(event) => {
        take(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      {picked ? (
        <div className="flex items-center gap-4 rounded-lg border border-line-soft bg-surface p-3">
          <MediaFrame src={picked.url} alt="Your product photo" sizes="96px" className="size-24 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate text-body font-medium text-ink">{picked.name}</p>
            <p className="font-mono text-caption text-ink-muted">{formatSize(picked.size)}</p>
          </div>
          <label htmlFor={inputId} className={buttonClasses({ variant: "secondary", size: "sm", className: "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-strong" })}>
            Replace
            {input}
          </label>
          <IconButton icon={Trash2} label="Remove photo" size="sm" onClick={() => setPicked(null)} />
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
            take(event.dataTransfer.files[0]);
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
