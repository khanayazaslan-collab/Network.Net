import { describe, it, expect, vi } from "vitest";
vi.mock("../lib/network-api", () => ({ networkRequest: vi.fn() }));
import { canStaff, toggleStaffPermission } from "../lib/network-staff";
import type { NetworkUser } from "../shared/network";
describe("staff frontend capability hints", () => {
  it("never treats badge as authority", () =>
    expect(
      canStaff(
        { role: "member", badgeMediaId: 123 } as NetworkUser,
        "design.edit",
      ),
    ).toBe(false));
  it("owner shows all permitted panels", () =>
    expect(canStaff({ role: "owner" } as NetworkUser, "design.publish")).toBe(
      true,
    ));
  it("moderator only sees explicitly granted permission", () => {
    const user = {
      role: "moderator",
      permissions: ["design.edit"],
    } as NetworkUser;
    expect(canStaff(user, "design.edit")).toBe(true);
    expect(canStaff(user, "invites.manage")).toBe(false);
  });
  it("publishing depends on editing, removing editing removes publish", () => {
    expect(toggleStaffPermission([], "design.publish", true)).toEqual([
      "design.publish",
      "design.edit",
    ]);
    expect(
      toggleStaffPermission(
        ["design.edit", "design.publish"],
        "design.edit",
        false,
      ),
    ).toEqual([]);
  });
});
