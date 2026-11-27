import { afterEach, describe, expect, it, vi } from "vitest";
import { isMailReady, isMediaReady } from "../server/network/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("NETWORK backend readiness", () => {
  it("does not claim mail readiness without all SMTP values", () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.test");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "user");
    vi.stubEnv("SMTP_FROM", "network@example.test");
    vi.stubEnv("SMTP_PASS", "");
    expect(isMailReady()).toBe(false);
  });

  it("keeps media available through the local-disk fallback without Forge credentials", () => {
    vi.stubEnv("BUILT_IN_FORGE_API_URL", "");
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "");
    expect(isMediaReady()).toBe(true);
  });
});
