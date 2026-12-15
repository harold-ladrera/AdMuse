import { getCloudinary } from "./client";

/**
 * Signed delivery URLs. Every image is `authenticated`, so Cloudinary refuses
 * any URL we didn't sign, and the signature covers the size too. Only the
 * data layer calls these, after it has checked the owner.
 */
const SIZES = {
  /** Chat list, variation tiles and the photo in a message. */
  thumb: 320,
  /** The preview. */
  large: 1280,
} as const;

export function signedImageUrl(publicId: string, size: keyof typeof SIZES): string {
  return getCloudinary().sdk.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    transformation: [{ width: SIZES[size], crop: "limit" }, { quality: "auto" }, { fetch_format: "auto" }],
  });
}

/** The original file, sent as a download. Browsers ignore `<a download>` for another site's files. */
export function signedDownloadUrl(publicId: string, format: string, filename: string): string {
  return getCloudinary().sdk.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    format,
    flags: `attachment:${filename}`,
  });
}
