import { FREE_MAX_SIDE } from "@/lib/plans";
import { getCloudinary } from "./client";

/**
 * Signed delivery URLs. Every image is `authenticated`, so Cloudinary refuses
 * any URL we didn't sign, and the signature covers the size too. Only the
 * data layer calls these, after it has checked the owner.
 */
const SIZES = {
  /** Chat list, variation tiles and the photo in a message. */
  thumb: { width: 320 },
  /** Photos shown large. A finished ad's preview comes from ad-urls.ts. */
  large: { width: 1280 },
  /** The most Free shows of a finished ad, on its long side. */
  free: { width: FREE_MAX_SIDE, height: FREE_MAX_SIDE },
} as const;

export function signedImageUrl(publicId: string, size: keyof typeof SIZES): string {
  return getCloudinary().sdk.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    transformation: [{ ...SIZES[size], crop: "limit" }, { quality: "auto" }, { fetch_format: "auto" }],
  });
}

/** The stored file as it is, for Cloudinary's own upload to read. Never sent to the browser. */
export function signedOriginalUrl(publicId: string, format: string): string {
  return getCloudinary().sdk.url(publicId, { resource_type: "image", type: "authenticated", sign_url: true, format });
}

/** The full picture without compression, to compare two images. Read by the server only. */
export function signedPixelsUrl(publicId: string): string {
  return getCloudinary().sdk.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    transformation: [{ fetch_format: "bmp" }],
  });
}
