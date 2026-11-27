import { describe, it, expect } from "vitest";
import {
  isOwner,
  isActiveAccount,
  isAdministrator,
  ownerCapabilities,
} from "../server/network/permissions";

const owner = {
  role: "owner" as const,
  username: "Docka",
  emailVerified: false,
  disabled: false,
};
describe("Docka explicit owner capabilities", () => {
  it("permits the explicitly named owner without claiming email verification", () => {
    expect(isOwner(owner)).toBe(true);
    expect(isActiveAccount(owner)).toBe(true);
    expect(owner.emailVerified).toBe(false);
    expect(isAdministrator(owner)).toBe(true);
    expect(ownerCapabilities(owner)).toEqual({
      ownerBadge: true,
      premiumUnlimited: true,
      canEditContent: true,
    });
  });
  it("does not grant owner rights from display/username alone", () => {
    const member = { ...owner, role: "member" as const };
    expect(isOwner(member)).toBe(false);
    expect(isActiveAccount(member)).toBe(false);
    expect(isAdministrator(member)).toBe(false);
    expect(ownerCapabilities(member).premiumUnlimited).toBe(false);
  });
  it("requires the correct owner identity and honors disabled state", () => {
    expect(isOwner({ ...owner, username: "SomeoneElse" })).toBe(false);
    expect(isActiveAccount({ ...owner, disabled: true })).toBe(false);
    expect(
      isActiveAccount({ ...owner, role: "member", emailVerified: true }),
    ).toBe(true);
  });
});
