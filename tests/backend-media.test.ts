import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { validateAndReencodeImage } from "../server/network/media";

describe("NETWORK backend media validation", () => {
  it("decodes by magic bytes and strips metadata through safe re-encoding", async () => {
    const source = await sharp({
      create: {
        width: 20,
        height: 12,
        channels: 3,
        background: { r: 210, g: 160, b: 120 },
      },
    })
      .withMetadata({ orientation: 6, density: 144 })
      .jpeg()
      .toBuffer();

    const result = await validateAndReencodeImage(
      source.toString("base64"),
      "image/jpeg",
    );
    const metadata = await sharp(result.body).metadata();
    expect(result.width).toBe(12);
    expect(result.height).toBe(20);
    expect(metadata.format).toBe("jpeg");
    expect(metadata.orientation).toBeUndefined();
  });

  it("rejects MIME spoofing and malformed base64", async () => {
    const source = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 1, g: 2, b: 3 },
      },
    })
      .png()
      .toBuffer();
    await expect(
      validateAndReencodeImage(source.toString("base64"), "image/webp"),
    ).rejects.toThrow("media_type_mismatch");
    await expect(
      validateAndReencodeImage("not-base64", "image/png"),
    ).rejects.toThrow("media_too_large_or_invalid");
  });
});
