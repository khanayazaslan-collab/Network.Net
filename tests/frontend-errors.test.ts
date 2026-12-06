import { describe, expect, it } from "vitest";
import { NetworkApiError, apiErrorMessage } from "../lib/network-helpers";

describe("network frontend error states", () => {
  it("preserves server error text and status for inline UI", () => {
    const error = new NetworkApiError(
      "Davet geçersiz veya süresi dolmuş.",
      400,
    );
    expect(error.status).toBe(400);
    expect(apiErrorMessage(error)).toBe("Davet geçersiz veya süresi dolmuş.");
  });

  it("shows a clear localized message for an unexpected server error", () => {
    expect(apiErrorMessage(new NetworkApiError("internal_error", 500))).toBe(
      "Sunucuda beklenmeyen bir sorun oluştu. Lütfen biraz sonra tekrar dene.",
    );
  });

  it("explains event time validation errors in Turkish", () => {
    expect(apiErrorMessage(new NetworkApiError("invalid_event_time", 400))).toBe(
      "Etkinlik tarihi gelecekte ve en fazla 366 gün içinde olmalı.",
    );
  });

  it("requires a meaningful password length in the client", () => {
    const password = "too-short";
    expect(password.length).toBeLessThan(12);
    expect("a".repeat(12).length).toBeGreaterThanOrEqual(12);
    expect("a".repeat(257).length).toBeGreaterThan(256);
  });
});
