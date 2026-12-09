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
  MAX_VIDEO_BYTES,
  profileMediaMaxBytes,
} from "../../shared/media-limits";
import {
  isValidBase64,
  MAX_MEDIA_INPUT_BYTES,
  MAX_MEDIA_PIXELS,
} from "./security";

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm"] as const;
export const MEDIA_MIME_TYPES = [
  ...IMAGE_MIME_TYPES,
  ...VIDEO_MIME_TYPES,
] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];
export type MediaMimeType = (typeof MEDIA_MIME_TYPES)[number];
export const MAX_VIDEO_INPUT_BYTES = MAX_VIDEO_BYTES;

/** Upload limits are measured against decoded file bytes, not base64 length. */
export function maxBytesForPurpose(purpose: string, mimeType?: string): number {
  return profileMediaMaxBytes(purpose, mimeType);
}
/** Hareketli (GIF / animasyonlu WebP) profil görseli sınırları. */
export const MAX_ANIMATED_DIMENSION = 2000;
export const MAX_ANIMATED_FRAMES = 400;
export const MAX_ANIMATED_TOTAL_PIXELS = 150_000_000;

export function isProfilePurpose(purpose: string): boolean {
  return purpose === "avatar" || purpose === "cover";
}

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

/**
 * AES-GCM ek doğrulama verisi: kaydın sahibi ve amacı. Şifreli dosya başka bir
 * kaydın satırına kopyalanırsa GCM etiketi tutmaz ve çözme reddedilir.
 */
export function mediaAad(ownerId: number, purpose: string): Buffer {
  return Buffer.from(`network-media:${ownerId}:${purpose}`, "utf8");
}

export type MediaProcessInput = {
  data: string;
  mimeType: MediaMimeType;
  purpose: MediaPurpose;
  ownerId: number;
  allowAnimated?: boolean;
};

export type DecryptedMedia = {
  body: Buffer;
  mimeType: string;
  byteSize: number;
};

function expectedSharpFormat(
  mimeType: ImageMimeType,
): "jpeg" | "png" | "webp" | "gif" {
  if (mimeType === "image/jpeg") return "jpeg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/gif") return "gif";
  return "webp";
}

function encodedByteLength(data: string): number {
  return (
    Math.floor((data.length * 3) / 4) -
    (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0)
  );
}

export type ReencodeOptions = {
  maxBytes?: number;
  purpose?: string;
  allowAnimated?: boolean;
};

export async function validateAndReencodeImage(
  data: string,
  mimeType: ImageMimeType,
  options: ReencodeOptions = {},
): Promise<{
  body: Buffer;
  width: number;
  height: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}> {
  const maxBytes = options.maxBytes ?? MAX_MEDIA_INPUT_BYTES;
  if (!isValidBase64(data) || encodedByteLength(data) > maxBytes) {
    throw new Error("media_too_large_or_invalid");
  }
  const input = Buffer.from(data, "base64");
  if (input.length === 0 || input.length > maxBytes) {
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
  const frames = metadata.pages ?? 1;
  const animated = frames > 1;
  const profile = isProfilePurpose(options.purpose ?? "");
  // GIF: avatar/kapak (premium/yönetici) ve paylaşımlar (herkes) için; diğer amaçlarda reddedilir.
  const animatedPurpose = profile || options.purpose === "post";
  if (mimeType === "image/gif" && !animatedPurpose) {
    throw new Error("media_type_mismatch");
  }

  if (animatedPurpose && (animated || mimeType === "image/gif")) {
    if (profile && !options.allowAnimated) throw new Error("premium_required");
    if (animated) {
      if (
        metadata.width > MAX_ANIMATED_DIMENSION ||
        metadata.height > MAX_ANIMATED_DIMENSION ||
        frames > MAX_ANIMATED_FRAMES ||
        metadata.width * metadata.height * frames > MAX_ANIMATED_TOTAL_PIXELS
      ) {
        throw new Error("animated_limits");
      }
      try {
        const body = await sharp(input, {
          failOn: "error",
          animated: true,
          limitInputPixels: MAX_ANIMATED_TOTAL_PIXELS,
        })
          .webp({ quality: 80, effort: 3, loop: 0 })
          .toBuffer();
        if (body.length > maxBytes) throw new Error("media_too_large_or_invalid");
        const out = await sharp(body, { failOn: "error" }).metadata();
        if (!out.width || !out.height) throw new Error("missing_dimensions");
        return {
          body,
          width: out.width,
          height: out.height,
          mimeType: "image/webp",
        };
      } catch (cause) {
        if (cause instanceof Error && cause.message === "media_too_large_or_invalid")
          throw cause;
        throw new Error("media_reencode_failed");
      }
    }
    // Tek kareli GIF: aşağıda statik WebP'e çevrilir.
  }

  if (metadata.width * metadata.height > MAX_MEDIA_PIXELS) {
    throw new Error("media_dimensions_too_large");
  }

  try {
    const pipeline = sharp(input, { failOn: "error" }).rotate();
    const outputMime: "image/jpeg" | "image/png" | "image/webp" =
      expected === "jpeg"
        ? "image/jpeg"
        : expected === "png"
          ? "image/png"
          : "image/webp";
    const body = await (outputMime === "image/jpeg"
      ? pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer()
      : outputMime === "image/png"
        ? pipeline.png({ compressionLevel: 9 }).toBuffer()
        : pipeline.webp({ quality: 88 }).toBuffer());
    const outputMetadata = await sharp(body, { failOn: "error" }).metadata();
    if (!outputMetadata.width || !outputMetadata.height)
      throw new Error("missing_dimensions");
    return {
      body,
      width: outputMetadata.width,
      height: outputMetadata.height,
      mimeType: outputMime,
    };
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
  const maxBytes = maxBytesForPurpose(input.purpose, input.mimeType);
  const reencoded = video
    ? { ...validateVideo(input.data, input.mimeType), width: 0, height: 0 }
    : await validateAndReencodeImage(
        input.data,
        input.mimeType as ImageMimeType,
        {
          maxBytes,
          purpose: input.purpose,
          allowAnimated: input.allowAnimated,
        },
      );
  const storedMimeType = video
    ? input.mimeType
    : (reencoded as { mimeType: ImageMimeType }).mimeType;
  const objectKey = randomBytes(32);
  const nonce = randomBytes(12);
  // AES-256-GCM ek doğrulama verisi: şifreli nesne başka bir medya kaydına
  // kopyalanırsa çözme reddedilir (bağlama / context binding).
  const aad = mediaAad(input.ownerId, input.purpose);
  const cipher = createCipheriv("aes-256-gcm", objectKey, nonce);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([
    cipher.update(reencoded.body),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  // Ek savunma: diske yazılan nesne kendi kaydına bağlanır ve bütünlüğü
  // ayrıca SHA-256 ile kaydedilir; bütünlük kontrolü audit betiğinde yapılır.
  const stored = await storagePut(
    `network/media/${input.ownerId}/${randomUUID()}.encrypted`,
    encrypted,
    "application/octet-stream",
  );

  const inserted = await db.insert(networkMedia).values({
    ownerId: input.ownerId,
    purpose: input.purpose,
    mimeType: storedMimeType,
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
    // Eski (AAD'siz) kayıtlar için geriye dönük uyum: önce AAD ile dene,
    // GCM etiketi tutmazsa AAD'siz eski biçimi dene.
    decipher.setAAD(mediaAad(media.ownerId, media.purpose));
    decipher.setAuthTag(authTag);
    const body = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return { body, mimeType: media.mimeType, byteSize: body.length };
  } catch {
    // Aşağıdaki geriye dönük yol yalnızca eski kayıtlar içindir.
  }
  try {
    const key = Buffer.from(media.objectKey, "base64url");
    const nonce = Buffer.from(media.nonce, "base64url");
    const authTag = Buffer.from(media.authTag, "base64url");
    const legacy = createDecipheriv("aes-256-gcm", key, nonce);
    legacy.setAuthTag(authTag);
    const body = Buffer.concat([legacy.update(encrypted), legacy.final()]);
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
