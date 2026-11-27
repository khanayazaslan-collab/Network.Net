import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import sharp, { type Metadata } from "sharp";
import { storagePut, storageRead } from "../storage";
import { networkMedia, type NetworkAccount } from "../../drizzle/schema";
import { type NetworkDb } from "./db";
import {
  isValidBase64,
  MAX_MEDIA_INPUT_BYTES,
  MAX_MEDIA_PIXELS,
} from "./security";

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm"] as const;
export const MEDIA_MIME_TYPES = [
  ...IMAGE_MIME_TYPES,
  ...VIDEO_MIME_TYPES,
] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];
export type MediaMimeType = (typeof MEDIA_MIME_TYPES)[number];
export const MAX_VIDEO_INPUT_BYTES = 25 * 1024 * 1024;

export function isVideoMimeType(mimeType: string): boolean {
  return (VIDEO_MIME_TYPES as readonly string[]).includes(mimeType);
}

/**
 * Videos are not re-encoded (no ffmpeg dependency): the container signature
 * must match the declared type and the size is capped. Unlike images, embedded
 * metadata (e.g. GPS tags) is NOT stripped from videos.
 */
export function validateVideo(
  data: string,
  mimeType: MediaMimeType,
): { body: Buffer } {
  if (!isVideoMimeType(mimeType)) throw new Error("media_type_mismatch");
  if (!isValidBase64(data)) throw new Error("media_too_large_or_invalid");
  if (encodedByteLength(data) > MAX_VIDEO_INPUT_BYTES)
    throw new Error("media_too_large_or_invalid");
  const body = Buffer.from(data, "base64");
  if (body.length < 16 || body.length > MAX_VIDEO_INPUT_BYTES)
    throw new Error("media_too_large_or_invalid");
  const isMp4 = body.subarray(4, 8).toString("latin1") === "ftyp";
  const isWebm =
    body[0] === 0x1a && body[1] === 0x45 && body[2] === 0xdf && body[3] === 0xa3;
  if (mimeType === "video/mp4" ? !isMp4 : !isWebm)
    throw new Error("media_type_mismatch");
  return { body };
}
export type MediaPurpose = "post" | "avatar" | "cover" | "badge" | "design";

export type MediaProcessInput = {
  data: string;
  mimeType: MediaMimeType;
  purpose: MediaPurpose;
  ownerId: number;
};

export type DecryptedMedia = {
  body: Buffer;
  mimeType: string;
  byteSize: number;
};

function expectedSharpFormat(mimeType: ImageMimeType): "jpeg" | "png" | "webp" {
  if (mimeType === "image/jpeg") return "jpeg";
  if (mimeType === "image/png") return "png";
  return "webp";
}

function encodedByteLength(data: string): number {
  return (
    Math.floor((data.length * 3) / 4) -
    (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0)
  );
}

export async function validateAndReencodeImage(
  data: string,
  mimeType: ImageMimeType,
): Promise<{ body: Buffer; width: number; height: number }> {
  if (!isValidBase64(data) || encodedByteLength(data) > MAX_MEDIA_INPUT_BYTES) {
    throw new Error("media_too_large_or_invalid");
  }
  const input = Buffer.from(data, "base64");
  if (input.length === 0 || input.length > MAX_MEDIA_INPUT_BYTES) {
    throw new Error("media_too_large_or_invalid");
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(input, { failOn: "error" }).metadata();
  } catch {
    throw new Error("media_decode_failed");
  }
  const expected = expectedSharpFormat(mimeType);
  if (metadata.format !== expected || !metadata.width || !metadata.height) {
    throw new Error("media_type_mismatch");
  }
  if (metadata.width * metadata.height > MAX_MEDIA_PIXELS) {
    throw new Error("media_dimensions_too_large");
  }

  try {
    const pipeline = sharp(input, { failOn: "error" }).rotate();
    const body = await (expected === "jpeg"
      ? pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer()
      : expected === "png"
        ? pipeline.png({ compressionLevel: 9 }).toBuffer()
        : pipeline.webp({ quality: 88 }).toBuffer());
    const outputMetadata = await sharp(body, { failOn: "error" }).metadata();
    if (!outputMetadata.width || !outputMetadata.height)
      throw new Error("missing_dimensions");
    return { body, width: outputMetadata.width, height: outputMetadata.height };
  } catch {
    throw new Error("media_reencode_failed");
  }
}

export async function processAndStoreMedia(
  db: NetworkDb,
  input: MediaProcessInput,
): Promise<number> {
  const video = isVideoMimeType(input.mimeType);
  if (video && input.purpose !== "post") throw new Error("media_type_mismatch");
  const reencoded = video
    ? { ...validateVideo(input.data, input.mimeType), width: 0, height: 0 }
    : await validateAndReencodeImage(input.data, input.mimeType as ImageMimeType);
  const objectKey = randomBytes(32);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", objectKey, nonce);
  const encrypted = Buffer.concat([
    cipher.update(reencoded.body),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const stored = await storagePut(
    `network/media/${input.ownerId}/${randomUUID()}.encrypted`,
    encrypted,
    "application/octet-stream",
  );

  const inserted = await db.insert(networkMedia).values({
    ownerId: input.ownerId,
    purpose: input.purpose,
    mimeType: input.mimeType,
    byteSize: reencoded.body.length,
    width: reencoded.width,
    height: reencoded.height,
    storageKey: stored.key,
    objectKey: objectKey.toString("base64url"),
    nonce: nonce.toString("base64url"),
    authTag: authTag.toString("base64url"),
  });
  const insertId = Number(
    (inserted as unknown as Array<{ insertId?: number }>)[0]?.insertId ?? 0,
  );
  if (!insertId) throw new Error("media_persist_failed");
  return insertId;
}

export async function downloadAndDecryptMedia(
  media: typeof networkMedia.$inferSelect,
): Promise<DecryptedMedia> {
  let encrypted: Buffer;
  try {
    encrypted = await storageRead(media.storageKey);
  } catch {
    throw new Error("media_download_failed");
  }
  try {
    const key = Buffer.from(media.objectKey, "base64url");
    const nonce = Buffer.from(media.nonce, "base64url");
    const authTag = Buffer.from(media.authTag, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAuthTag(authTag);
    const body = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return { body, mimeType: media.mimeType, byteSize: body.length };
  } catch {
    throw new Error("media_decrypt_failed");
  }
}

export function accountCanSeeProfileMedia(
  viewer: NetworkAccount,
  owner: NetworkAccount,
  isFollowing: boolean,
): boolean {
  return (
    viewer.id === owner.id ||
    viewer.role === "admin" ||
    owner.profileVisibility === "public" ||
    isFollowing
  );
}
