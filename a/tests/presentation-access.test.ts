import { describe, it, expect } from "vitest";
import {
  isDiscoverableAccount,
  requiresActiveMediaOwner,
} from "../server/network/presentation-access";
describe("staff presence and site asset lifecycle", () => {
  it("shows valid active email-free moderator but not orphan or unverified normal member", () => {
    const a = {
      role: "moderator" as const,
      username: "mod_1",
      emailVerified: false,
      disabled: false,
    };
    expect(isDiscoverableAccount(a, true)).toBe(true);
    expect(isDiscoverableAccount(a, false)).toBe(false);
    expect(isDiscoverableAccount({ ...a, disabled: true }, true)).toBe(false);
    expect(isDiscoverableAccount({ ...a, role: "member" }, true)).toBe(false);
  });
  it("published design asset does not require uploader to remain active; personal media still does", () => {
    expect(requiresActiveMediaOwner("design")).toBe(false);
    for (const purpose of ["post", "avatar", "cover", "badge"])
      expect(requiresActiveMediaOwner(purpose)).toBe(true);
  });
});
