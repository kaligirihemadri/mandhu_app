/* Server-side Cloudinary signing. Secrets stay in Worker env and never reach the browser. */

export interface CloudinaryBindings {
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  CLOUDINARY_URL?: string;
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

const encoder = new TextEncoder();

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha1Hex(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(value))));
}

export function cloudinaryConfig(env: CloudinaryBindings): CloudinaryConfig | null {
  let cloudName = (env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  let apiKey = (env.CLOUDINARY_API_KEY ?? '').trim();
  let apiSecret = (env.CLOUDINARY_API_SECRET ?? '').trim();

  if ((!cloudName || !apiKey || !apiSecret) && env.CLOUDINARY_URL) {
    const match = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(env.CLOUDINARY_URL.trim());
    if (match) {
      apiKey = apiKey || decodeURIComponent(match[1]);
      apiSecret = apiSecret || decodeURIComponent(match[2]);
      cloudName = cloudName || match[3].trim();
    }
  }
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export async function signCloudinaryUpload(config: CloudinaryConfig, folder: string, timestamp: number) {
  // Cloudinary expects parameters sorted by key, followed by the API secret.
  const signature = await sha1Hex(`folder=${folder}&timestamp=${timestamp}${config.apiSecret}`);
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    signature,
    folder,
  };
}

/** Only photos from our Cloudinary cloud are accepted for shop, licence and rider images. */
export function isCloudinaryImageUrl(value: unknown, cloudName?: string): value is string {
  if (typeof value !== 'string') return false;
  const url = value.trim();
  if (url.length < 20 || url.length > 600) return false;
  const match = /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/image\/upload\/[^\s]+$/i.exec(url);
  if (!match) return false;
  return !cloudName || match[1].toLowerCase() === cloudName.toLowerCase();
}
