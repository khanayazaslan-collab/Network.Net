import { NetworkApiError } from "./network-helpers";

export function validatePickedBase64(data: string): {
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
} {
  const bytes =
    Math.floor((data.length * 3) / 4) -
    (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes > 5 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new NetworkApiError(
      "Görsel geçersiz veya 5 MiB sınırını aşıyor.",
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
        : null;
  if (!mimeType)
    throw new NetworkApiError(
      "Yalnızca JPEG, PNG veya WebP görseller kabul edilir.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  return { data, mimeType };
}

export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
export type PickedMediaMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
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
      "JPEG, PNG, WebP, MP4 veya WebM dosyası seç.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  const isVideo = mimeType.startsWith("video/");
  if (blob.size > (isVideo ? MAX_VIDEO_BYTES : 5 * 1024 * 1024))
    throw new NetworkApiError(
      isVideo
        ? "Video 25 MiB sınırını aşıyor."
        : "Görsel 5 MiB sınırını aşıyor.",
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
