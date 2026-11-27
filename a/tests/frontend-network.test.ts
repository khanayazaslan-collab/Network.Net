import { describe, expect, it } from "vitest";
import {
  apiErrorMessage,
  normalizeApiBaseUrl,
  parseNetworkToken,
} from "../lib/network-helpers";

describe("network frontend URL and token helpers", () => {
  it("normalizes an external HTTPS API origin and removes the API suffix", () => {
    expect(
      normalizeApiBaseUrl(" https://api.example.com/api/network/ ", true),
    ).toBe("https://api.example.com");
  });

  it("rejects localhost, preview, and non-HTTPS native endpoints", () => {
    expect(() => normalizeApiBaseUrl("http://localhost:3000", true)).toThrow();
    expect(() =>
      normalizeApiBaseUrl("https://3000-preview.example.com", true),
    ).toThrow();
  });

  it("parses raw tokens and full verification/reset links without exposing them", () => {
    expect(
      parseNetworkToken(
        "https://network.example.com/auth/verify?token=abc12345",
      ),
    ).toBe("abc12345");
    expect(
      parseNetworkToken(
        "https://network.example.com/auth/reset#resetToken=reset12345",
      ),
    ).toBe("reset12345");
    expect(parseNetworkToken("short")).toBeNull();
  });

  it("keeps API errors safe and readable", () => {
    expect(apiErrorMessage(new Error("E-posta zaten kayıtlı."))).toBe(
      "E-posta zaten kayıtlı.",
    );
    expect(apiErrorMessage({})).toBe("İşlem tamamlanamadı.");
  });
});
