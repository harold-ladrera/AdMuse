"use client";

import { useRef, useState } from "react";
import { createUpload } from "@/app/studio/actions";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 2 * 60 * 1000;

export type PickedPhoto = {
  file: File;
  /** Local URL for showing the photo before and after it uploads. */
  previewUrl: string;
  status: "uploading" | "uploaded" | "failed";
  /** Set once uploaded. The only thing the server needs to find the file. */
  uploadId: string | null;
  /** False when trying the same file again can't help. */
  canRetry: boolean;
};

function checkFile(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > MAX_BYTES) return "That photo is over 10 MB. Try a smaller one.";
  return null;
}

/**
 * Uploads a picked photo straight to Cloudinary with fields our server signed.
 * The checks here only save the user time: the signature and startChat decide.
 */
export function usePhotoUpload() {
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The upload in progress. Picking again or removing the photo cancels it.
  const current = useRef<AbortController | null>(null);

  async function upload(file: File, previewUrl: string) {
    const controller = new AbortController();
    current.current?.abort();
    current.current = controller;
    setError(null);
    setPhoto({ file, previewUrl, status: "uploading", uploadId: null, canRetry: true });

    let uploadId: string | null = null;
    let refused = false;
    try {
      const signed = await createUpload();
      if ("error" in signed) {
        if (controller.signal.aborted) return;
        setPhoto({ file, previewUrl, status: "failed", uploadId: null, canRetry: false });
        setError(signed.error);
        return;
      }
      const body = new FormData();
      for (const [name, value] of Object.entries(signed.fields)) body.set(name, value);
      body.set("file", file);
      const response = await fetch(signed.url, {
        method: "POST",
        body,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(UPLOAD_TIMEOUT_MS)]),
      });
      if (response.ok) uploadId = signed.uploadId;
      else refused = response.status === 400;
    } catch {
      // Offline, cancelled or too slow. Shown below as failed, unless it was cancelled.
    }

    if (controller.signal.aborted) return;
    if (uploadId) {
      setPhoto({ file, previewUrl, status: "uploaded", uploadId, canRetry: false });
    } else {
      setPhoto({ file, previewUrl, status: "failed", uploadId: null, canRetry: !refused });
      setError(refused ? "We couldn't use that photo. Try a different one." : "The upload didn't finish. Try again.");
    }
  }

  /** Cancels any upload and forgets the photo. */
  function clear() {
    current.current?.abort();
    // Not in an effect: this page stays mounted while hidden, and still needs the URL when it comes back.
    if (photo) URL.revokeObjectURL(photo.previewUrl);
    setPhoto(null);
    setError(null);
  }

  function pick(file: File | undefined) {
    if (!file) return;
    clear();
    const problem = checkFile(file);
    if (problem) setError(problem);
    else void upload(file, URL.createObjectURL(file));
  }

  function retry() {
    if (photo) void upload(photo.file, photo.previewUrl);
  }

  return { photo, error, pick, clear, retry };
}
