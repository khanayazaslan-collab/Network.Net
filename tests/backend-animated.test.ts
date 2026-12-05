import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  maxBytesForPurpose,
  validateAndReencodeImage,
} from "../server/network/media";
import {
  MAX_AVATAR_PHOTO_BYTES,
  MAX_COVER_IMAGE_BYTES,
  MAX_POST_IMAGE_BYTES,
  MAX_PROFILE_GIF_BYTES,
} from "../shared/media-limits";

async function gifBase64(): Promise<string> {
  const buffer = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "#ff0000" },
  })
    .gif()
    .toBuffer();
  return buffer.toString("base64");
}

describe("profil görseli sınırları ve hareketli görsel", () => {
  it("profil fotoğrafı 50 MB, GIF 100 MB, kapak 100 MB ve gönderiler 5 MB", () => {
    expect(maxBytesForPurpose("avatar", "image/jpeg")).toBe(
      MAX_AVATAR_PHOTO_BYTES,
    );
    expect(maxBytesForPurpose("avatar", "image/gif")).toBe(
      MAX_PROFILE_GIF_BYTES,
    );
    expect(maxBytesForPurpose("cover", "image/gif")).toBe(
      MAX_COVER_IMAGE_BYTES,
    );
    expect(maxBytesForPurpose("post")).toBe(MAX_POST_IMAGE_BYTES);
  });

  it("premium olmayan hesap profil görseli olarak GIF yükleyemez", async () => {
    await expect(
      validateAndReencodeImage(await gifBase64(), "image/gif", {
        purpose: "avatar",
        allowAnimated: false,
        maxBytes: maxBytesForPurpose("avatar"),
      }),
    ).rejects.toThrow("premium_required");
  });

  it("premium/yönetici hesap GIF yükleyebilir (tek kare WebP'e çevrilir)", async () => {
    const result = await validateAndReencodeImage(await gifBase64(), "image/gif", {
      purpose: "avatar",
      allowAnimated: true,
      maxBytes: maxBytesForPurpose("avatar"),
    });
    expect(result.mimeType).toBe("image/webp");
    expect(result.width).toBe(16);
  });

  it("GIF paylaşımlarda (post) herkes için kabul edilir", async () => {
    const result = await validateAndReencodeImage(await gifBase64(), "image/gif", {
      purpose: "post",
      allowAnimated: false,
      maxBytes: maxBytesForPurpose("post"),
    });
    expect(result.mimeType).toBe("image/webp");
  });

  it("GIF rozet/tasarım gibi amaçlarda kabul edilmez", async () => {
    await expect(
      validateAndReencodeImage(await gifBase64(), "image/gif", {
        purpose: "design",
        allowAnimated: true,
        maxBytes: maxBytesForPurpose("design"),
      }),
    ).rejects.toThrow("media_type_mismatch");
  });
});
