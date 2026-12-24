import { api } from './api';

export type UploadKind = 'shop' | 'licence' | 'rider';
export type SignupRole = 'shop' | 'rider';

interface SignResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

export async function uploadImage(
  file: File,
  kind: UploadKind,
  opts: { pendingToken?: string; signupRole?: SignupRole } = {},
): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error('Use a JPG, PNG or WebP image.');
  if (file.size > MAX_BYTES) throw new Error('Image must be smaller than 5 MB.');

  let signupToken: string | undefined;
  if (opts.signupRole) {
    const tokenRes = await api<{ token: string }>('/api/uploads/signup-token', {
      method: 'POST',
      body: { role: opts.signupRole },
    });
    signupToken = tokenRes.token;
  }

  const sign = await api<SignResponse>('/api/uploads/sign', {
    method: 'POST',
    body: { kind, pendingToken: opts.pendingToken, signupToken },
  });

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sign.apiKey);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('folder', sign.folder);

  let res: Response;
  try {
    res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sign.cloudName)}/image/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('Could not reach the photo service. Check your internet and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.secure_url) {
    throw new Error(data?.error?.message ?? 'Photo upload failed. Try again.');
  }
  return String(data.secure_url);
}
