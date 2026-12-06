import { afterEach, describe, expect, it, vi } from "vitest";
import { isMailReady, isMediaReady } from "../server/network/config";
import { withTiDBCloudTls } from "../drizzle/mysql-url";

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

  it("adds verified TLS to TiDB Cloud MySQL URLs", () => {
    const url = new URL(
      withTiDBCloudTls(
        "mysql://user:password@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/test",
      ),
    );
    expect(JSON.parse(url.searchParams.get("ssl") ?? "null")).toEqual({
      rejectUnauthorized: true,
    });
  });

  it("does not change TLS options for non-TiDB MySQL URLs", () => {
    const url = withTiDBCloudTls("mysql://user:password@127.0.0.1:3306/network");
    expect(new URL(url).searchParams.has("ssl")).toBe(false);
  });

  it("overrides an insecure TLS query option for TiDB Cloud URLs", () => {
    const url = new URL(
      withTiDBCloudTls(
        "mysql://user:password@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/test?ssl=false",
      ),
    );
    expect(JSON.parse(url.searchParams.get("ssl") ?? "null")).toEqual({
      rejectUnauthorized: true,
    });
  });
});
