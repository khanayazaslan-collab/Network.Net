import { describe, expect, it } from "vitest";
import { validateVideo } from "../server/network/media";

const mp4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from("ftypisom"),
  Buffer.alloc(32),
]);
const webm = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  Buffer.alloc(32),
]);

describe("video doğrulama", () => {
  it("imza ile bildirilen türü eşleştirir", () => {
    expect(validateVideo(mp4.toString("base64"), "video/mp4").body.length).toBe(
      mp4.length,
    );
    expect(
      validateVideo(webm.toString("base64"), "video/webm").body.length,
    ).toBe(webm.length);
  });

  it("türü uyuşmayan veya bozuk veriyi reddeder", () => {
    expect(() => validateVideo(webm.toString("base64"), "video/mp4")).toThrow(
      "media_type_mismatch",
    );
    expect(() => validateVideo("not-base64", "video/mp4")).toThrow(
      "media_too_large_or_invalid",
    );
    expect(() =>
      validateVideo(mp4.toString("base64"), "image/png" as never),
    ).toThrow("media_type_mismatch");
  });
});
