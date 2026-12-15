import { v2 as cloudinary } from "cloudinary";

/**
 * The Cloudinary SDK with our keys. Only lib/cloudinary/ imports it, and only
 * on the server: it holds the API secret.
 */
function readConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in .env.");
  }
  return { cloudName, apiKey, apiSecret };
}

export function getCloudinary() {
  const config = readConfig();
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
    urlAnalytics: false,
  });
  return { sdk: cloudinary, ...config };
}

/** The SDK's own `timeout` option never aborts, so every call to it goes through this. */
export async function withTimeout<T>(call: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Cloudinary didn't answer within ${ms} ms.`)), ms);
  });
  try {
    return await Promise.race([call, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
