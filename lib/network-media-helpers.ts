import { NetworkApiError } from "./network-helpers";
import {
  BYTES_PER_MB,
  MAX_POST_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from "@shared/media-limits";

export function validatePickedBase64(
  data: string,
  maxBytes = MAX_POST_IMAGE_BYTES,
): {
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
} {
  const bytes =
    Math.floor((data.length * 3) / 4) -
    (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes > maxBytes || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new NetworkApiError(
      `Görsel geçersiz veya ${Math.round(maxBytes / BYTES_PER_MB)} MB sınırını aşıyor.`,
      0,
      "MEDIA_TOO_LARGE",
    );
  }
  const mimeType = data.startsWith("/9j/")
    ? "image/jpeg"
    : data.startsWith("iVBORw0KGgo")
      ? "image/png"
      : data.startsWith("UklGR")
        ? "image/webp"
        : data.startsWith("R0lGOD")
          ? "image/gif"
          : null;
  if (!mimeType)
    throw new NetworkApiError(
      "Yalnızca JPEG, PNG, WebP veya GIF görseller kabul edilir.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  return { data, mimeType };
}

export type PickedMediaMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "video/mp4"
  | "video/webm";

/** Tarayıcıda seçilen dosyayı (Blob/File) base64'e çevirir; türü dosya imzasından doğrular. */
export async function blobToPostMedia(
  blob: Blob,
): Promise<{ data: string; mimeType: PickedMediaMime }> {
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const ascii = (a: number, b: number) =>
    String.fromCharCode(...Array.from(head.slice(a, b)));
  let mimeType: PickedMediaMime | null = null;
  if (head[0] === 0xff && head[1] === 0xd8) mimeType = "image/jpeg";
  else if (ascii(1, 4) === "PNG") mimeType = "image/png";
  else if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    mimeType = "image/webp";
  else if (ascii(0, 4) === "GIF8") mimeType = "image/gif";
  else if (ascii(4, 8) === "ftyp") mimeType = "video/mp4";
  else if (
    head[0] === 0x1a &&
    head[1] === 0x45 &&
    head[2] === 0xdf &&
    head[3] === 0xa3
  )
    mimeType = "video/webm";
  if (!mimeType)
    throw new NetworkApiError(
      "JPEG, PNG, WebP, GIF, MP4 veya WebM dosyası seç.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  const isVideo = mimeType.startsWith("video/");
  if (blob.size > (isVideo ? MAX_VIDEO_BYTES : MAX_POST_IMAGE_BYTES))
    throw new NetworkApiError(
      isVideo
        ? "Video 25 MB sınırını aşıyor."
        : "Görsel 5 MB sınırını aşıyor.",
      0,
      "MEDIA_TOO_LARGE",
    );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return { data: btoa(binary), mimeType };
}

/** GIF ya da animasyonlu WebP mi? (dosya başlığından; kırpma hareketi bozacağı için kırpılmaz) */
export async function isAnimatedImage(blob: Blob): Promise<boolean> {
  const head = new Uint8Array(await blob.slice(0, 32).arrayBuffer());
  const ascii = (a: number, b: number) =>
    String.fromCharCode(...Array.from(head.slice(a, b)));
  if (ascii(0, 4) === "GIF8") return true;
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP" && ascii(12, 16) === "VP8X")
    return (head[20] & 0x02) !== 0;
  return false;
}

export type ProfileImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif";

/** Profil görseli (JPEG/PNG/WebP/GIF) dosyasını base64'e çevirir; türü imzadan doğrular. */
export async function blobToImageMedia(
  blob: Blob,
  maxBytes: number,
): Promise<{ data: string; mimeType: ProfileImageMime }> {
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const ascii = (a: number, b: number) =>
    String.fromCharCode(...Array.from(head.slice(a, b)));
  let mimeType: ProfileImageMime | null = null;
  if (head[0] === 0xff && head[1] === 0xd8) mimeType = "image/jpeg";
  else if (ascii(1, 4) === "PNG") mimeType = "image/png";
  else if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") mimeType = "image/webp";
  else if (ascii(0, 4) === "GIF8") mimeType = "image/gif";
  if (!mimeType)
    throw new NetworkApiError(
      "JPEG, PNG, WebP veya GIF dosyası seç.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  if (blob.size > maxBytes)
    throw new NetworkApiError(
      `Görsel ${Math.round(maxBytes / BYTES_PER_MB)} MB sınırını aşıyor.`,
      0,
      "MEDIA_TOO_LARGE",
    );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return { data: btoa(binary), mimeType };
}
