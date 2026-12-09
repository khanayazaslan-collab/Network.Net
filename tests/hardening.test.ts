import { describe, expect, it } from "vitest";
import { isSafeStorageKey } from "../server/_core/storageProxy";
import { errorCode } from "../server/network/routes";

describe("depolama anahtarı doğrulaması", () => {
  it("normal anahtarları kabul eder", () => {
    expect(isSafeStorageKey("network/media/12/abc.encrypted")).toBe(true);
    expect(isSafeStorageKey("a")).toBe(true);
    expect(isSafeStorageKey("x_y-z.1/file-2.bin")).toBe(true);
  });

  it("yol geçişi ve mutlak yolları reddeder", () => {
    expect(isSafeStorageKey("../../.env")).toBe(false);
    expect(isSafeStorageKey("a/../../b")).toBe(false);
    expect(isSafeStorageKey("/etc/passwd")).toBe(false);
    expect(isSafeStorageKey("a\\b")).toBe(false);
    expect(isSafeStorageKey("a//b")).toBe(false);
    expect(isSafeStorageKey("./a")).toBe(false);
  });

  it("kontrol karakterlerini ve aşırı uzunluğu reddeder", () => {
    expect(isSafeStorageKey("a\u0000b")).toBe(false);
    expect(isSafeStorageKey("a\nb")).toBe(false);
    expect(isSafeStorageKey("a".repeat(600))).toBe(false);
    expect(isSafeStorageKey("")).toBe(false);
  });
});

describe("hata kodu çözümleme", () => {
  it("drizzle sarmalayıcısındaki sürücü kodunu bulur", () => {
    const wrapped = new Error("Failed query", {
      cause: Object.assign(new Error("access denied"), { code: "ER_ACCESS_DENIED_ERROR" }),
    });
    expect(errorCode(wrapped)).toBe("ER_ACCESS_DENIED_ERROR");
  });

  it("kod yoksa unknown döner", () => {
    expect(errorCode(new Error("x"))).toBe("unknown");
    expect(errorCode(undefined)).toBe("unknown");
  });
});
