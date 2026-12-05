/** User-facing upload limits use decimal megabytes: 1 MB = 1,000,000 bytes. */
export const BYTES_PER_MB = 1_000_000;

export const MAX_POST_IMAGE_BYTES = 5 * BYTES_PER_MB;
export const MAX_VIDEO_BYTES = 25 * BYTES_PER_MB;
export const MAX_AVATAR_PHOTO_BYTES = 50 * BYTES_PER_MB;
export const MAX_PROFILE_GIF_BYTES = 100 * BYTES_PER_MB;
export const MAX_COVER_IMAGE_BYTES = 100 * BYTES_PER_MB;
/** 100 MB base64 plus JSON framing needs about 134 MB. */
export const MAX_MEDIA_JSON_BODY_BYTES = 140 * BYTES_PER_MB;

export function profileMediaMaxBytes(
  purpose: string,
  mimeType?: string,
): number {
  if (purpose === "cover") return MAX_COVER_IMAGE_BYTES;
  if (purpose === "avatar") {
    return mimeType === "image/gif"
      ? MAX_PROFILE_GIF_BYTES
      : MAX_AVATAR_PHOTO_BYTES;
  }
  return MAX_POST_IMAGE_BYTES;
}
