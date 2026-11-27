import { describe, it, expect } from "vitest";
import { parseNetworkToken } from "../lib/network-helpers";
import { validatePickedBase64 } from "../lib/network-media-helpers";

describe("actual email links and native image payloads", () => {
  it("accepts exact backend verify/reset query names", () => {
    expect(
      parseNetworkToken(
        "https://network.example/auth/verify?verify=example-token-123",
      ),
    ).toBe("example-token-123");
    expect(
      parseNetworkToken(
        "https://network.example/auth/reset?reset=example-token-456",
      ),
    ).toBe("example-token-456");
  });
  it("detects byte signature rather than trusting picker mime metadata", () => {
    expect(validatePickedBase64("/9j/AAAA").mimeType).toBe("image/jpeg");
    expect(validatePickedBase64("iVBORw0KGgoAAA==").mimeType).toBe("image/png");
    expect(validatePickedBase64("UklGRgAAAA==").mimeType).toBe("image/webp");
    expect(() => validatePickedBase64("Z2lmAAAA")).toThrow();
  });
});
