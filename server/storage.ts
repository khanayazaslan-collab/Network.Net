// Preconfigured storage helpers for Manus WebDev templates
// Uploads via Forge Server presigned URL to S3 (PUT direct).
// Downloads return /manus-storage/{key} paths served via 307 redirect.

import { promises as fs } from "node:fs";
import path from "node:path";
import { ENV } from "./_core/env";

/**
 * Manus Forge yapılandırması yoksa (kendi bilgisayarında/sunucunda çalıştırma)
 * şifreli nesneler yerel diske yazılır. Dizin LOCAL_STORAGE_DIR ile değiştirilir.
 * Disktekiler zaten AES-GCM ile şifreli içeriktir; anahtarlar veritabanındadır.
 */
function isForgeConfigured(): boolean {
  return Boolean(ENV.forgeApiUrl && ENV.forgeApiKey);
}

function localStorageRoot(): string {
  return path.resolve(process.env.LOCAL_STORAGE_DIR || "data/storage");
}

function localPathFor(key: string): string {
  const root = localStorageRoot();
  const target = path.resolve(root, normalizeKey(key));
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return target;
}

function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;

  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY",
    );
  }

  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  if (!isForgeConfigured()) {
    const localKey = appendHashSuffix(normalizeKey(relKey));
    const target = localPathFor(localKey);
    // Dizin ve dosya izinleri sınırlandırılır: şifreli medya başka sistem
    // kullanıcıları tarafından okunamaz (0o700 / 0o600).
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.writeFile(
      target,
      typeof data === "string" ? Buffer.from(data) : data,
      { mode: 0o600 },
    );
    return { key: localKey, url: `/manus-storage/${localKey}` };
  }
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));

  // 1. Get presigned PUT URL from Forge
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);

  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` },
  });

  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }

  const { url: s3Url } = (await presignResp.json()) as { url: string };
  if (!s3Url) throw new Error("Forge returned empty presign URL");

  // 2. PUT file directly to S3
  const blob =
    typeof data === "string"
      ? new Blob([data], { type: contentType })
      : new Blob([data as any], { type: contentType });

  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }

  return { key, url: `/manus-storage/${key}` };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `/manus-storage/${key}` };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = normalizeKey(relKey);

  const getUrl = new URL("v1/storage/presign/get", forgeUrl + "/");
  getUrl.searchParams.set("path", key);

  const resp = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` },
  });

  if (!resp.ok) {
    const msg = await resp.text().catch(() => resp.statusText);
    throw new Error(`Storage signed URL failed (${resp.status}): ${msg}`);
  }

  const { url } = (await resp.json()) as { url: string };
  return url;
}

/** Nesnenin ham baytlarını okur: Forge varsa imzalı URL'den, yoksa yerel diskten. */
export async function storageRead(relKey: string): Promise<Buffer> {
  if (!isForgeConfigured()) {
    return fs.readFile(localPathFor(relKey));
  }
  const signedUrl = await storageGetSignedUrl(relKey);
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error(`Storage download failed (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}
