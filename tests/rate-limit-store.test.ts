import { describe, expect, it } from "vitest";
import { limiterStoreStatus } from "../server/network/rate-limit-store";
import { guardSummary } from "../server/network/security-guard";

describe("hız limiti deposu", () => {
  it("NETWORK_REDIS_URL yoksa bellek modunda çalışır", () => {
    const previous = process.env.NETWORK_REDIS_URL;
    delete process.env.NETWORK_REDIS_URL;
    try {
      const status = limiterStoreStatus();
      expect(status.mode).toBe("memory");
      expect(status.configured).toBe(false);
      expect(status.down).toBe(false);
    } finally {
      if (previous !== undefined) process.env.NETWORK_REDIS_URL = previous;
    }
  });

  it("ayarlandığında redis modunu bildirir (bağlantı kurulmadan)", () => {
    const previous = process.env.NETWORK_REDIS_URL;
    process.env.NETWORK_REDIS_URL = "redis://127.0.0.1:6379/0";
    try {
      const status = limiterStoreStatus();
      expect(status.mode).toBe("redis");
      expect(status.configured).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.NETWORK_REDIS_URL;
      else process.env.NETWORK_REDIS_URL = previous;
    }
  });

  it("güvenlik özeti limit deposunun modunu içerir", () => {
    const previous = process.env.NETWORK_REDIS_URL;
    delete process.env.NETWORK_REDIS_URL;
    try {
      const summary = guardSummary(5);
      expect(summary.limiterStore.mode).toBe("memory");
      expect(Array.isArray(summary.allowedHosts)).toBe(true);
    } finally {
      if (previous !== undefined) process.env.NETWORK_REDIS_URL = previous;
    }
  });
});
