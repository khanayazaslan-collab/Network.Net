import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from "../server/network/security";

describe("NETWORK backend security primitives", () => {
  it("uses a slow salted password hash and verifies it without storing plaintext", async () => {
    const password = "a sufficiently long password";
    const encoded = await hashPassword(password);

    expect(encoded).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(encoded).not.toContain(password);
    expect(await verifyPassword(password, encoded)).toBe(true);
    expect(
      await verifyPassword("a different sufficiently long password", encoded),
    ).toBe(false);
  });

  it("rejects passwords outside the agreed bounds", async () => {
    await expect(hashPassword("too-short")).rejects.toThrow("invalid_password");
    await expect(hashPassword("x".repeat(257))).rejects.toThrow(
      "invalid_password",
    );
  });

  it("rejects corrupted or attacker-controlled scrypt cost parameters", async () => {
    const password = "a sufficiently long password";
    const encoded = await hashPassword(password);
    const excessiveCost = encoded.replace("$32768$", "$1099511627776$");

    await expect(verifyPassword(password, excessiveCost)).resolves.toBe(false);
  });

  it("hashes opaque tokens before persistence and compares setup values in constant time", () => {
    const raw = "only-the-caller-should-see-this";
    const digest = hashOpaqueToken(raw);
    expect(digest).toHaveLength(64);
    expect(digest).not.toBe(raw);
    expect(hashOpaqueToken(raw)).toBe(digest);
    expect(constantTimeEqual("setup-key", "setup-key")).toBe(true);
    expect(constantTimeEqual("setup-key", "wrong-key")).toBe(false);
  });
});
