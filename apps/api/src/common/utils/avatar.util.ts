/**
 * Converts stored inline base64 data-URI avatars into a lightweight cacheable
 * API endpoint URL (`/users/:id/avatar?v=<updatedAt>`) so directory & dashboard
 * JSON responses never ship multi-hundred-KB base64 blobs.
 */
export function toAvatarReferenceUrl(
  userId: string,
  hasAvatar: boolean,
  updatedAt: Date | string,
  rawAvatarUrl?: string | null,
): string | null {
  if (!hasAvatar) return null;
  if (rawAvatarUrl && /^https:\/\//i.test(rawAvatarUrl)) {
    return rawAvatarUrl;
  }
  const ts =
    updatedAt instanceof Date
      ? updatedAt.getTime()
      : new Date(updatedAt).getTime() || 1;
  return `/users/${userId}/avatar?v=${ts}`;
}

export function decodeDataUriAvatar(
  dataUri: string,
): { mimeType: string; buffer: Buffer } | null {
  const match = dataUri.match(
    /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/,
  );
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  return { mimeType, buffer };
}
