import { z } from "zod";
import { getCloudinary, withTimeout } from "./client";

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const FORMATS = ["jpg", "png", "webp"] as const;

/** Everything the browser needs to post one file straight to Cloudinary. */
export type SignedUpload = {
  uploadId: string;
  url: string;
  /** Sent as they are, next to `file`. Changing one breaks the signature. */
  fields: Record<string, string>;
};

/** The user's private folder. The user id always comes from the session, never from the browser. */
export function uploadFolder(userId: string): string {
  return `users/${userId}/uploads`;
}

export function uploadPublicId(userId: string, uploadId: string): string {
  return `${uploadFolder(userId)}/${uploadId}`;
}

/**
 * Signs one upload. The server picks every param. `overwrite` is off, so using
 * a signature twice (it lasts an hour) can't change a photo.
 */
export function signUpload(userId: string, uploadId: string, now = new Date()): SignedUpload {
  const { sdk, cloudName, apiKey, apiSecret } = getCloudinary();
  const params = {
    allowed_formats: FORMATS.join(","),
    // The account uses dynamic folders, so the public id's path alone would leave the file in the root.
    asset_folder: uploadFolder(userId),
    overwrite: "false",
    public_id: uploadPublicId(userId, uploadId),
    timestamp: String(Math.floor(now.getTime() / 1000)),
    type: "authenticated",
  };
  return {
    uploadId,
    url: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    fields: { ...params, api_key: apiKey, signature: sdk.utils.api_sign_request(params, apiSecret) },
  };
}

const uploadedPhotoSchema = z.object({
  public_id: z.string(),
  asset_id: z.string().min(1),
  resource_type: z.literal("image"),
  type: z.literal("authenticated"),
  format: z.enum(FORMATS),
  bytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

/** The photo columns of an Asset row, as Cloudinary reports them. */
export type UploadedPhoto = {
  publicId: string;
  cloudinaryAssetId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
};

function isNotFound(error: unknown): boolean {
  // The SDK rejects with a plain object: { error: { http_code, message } }.
  return z.object({ error: z.object({ http_code: z.literal(404) }) }).safeParse(error).success;
}

/**
 * Asks Cloudinary for this user's upload. Null when there is no such file in
 * the user's own folder or it isn't a photo we accept. Throws when Cloudinary
 * can't answer.
 */
export async function findUpload(userId: string, uploadId: string): Promise<UploadedPhoto | null> {
  const publicId = uploadPublicId(userId, uploadId);
  let resource: unknown;
  try {
    resource = await withTimeout(
      getCloudinary().sdk.api.resource(publicId, { resource_type: "image", type: "authenticated" }),
      10_000,
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }

  const parsed = uploadedPhotoSchema.safeParse(resource);
  if (!parsed.success || parsed.data.public_id !== publicId) return null;
  const { asset_id, width, height, format, bytes } = parsed.data;
  return { publicId, cloudinaryAssetId: asset_id, width, height, format, bytes };
}
