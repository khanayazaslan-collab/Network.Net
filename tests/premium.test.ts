import { describe, expect, it } from "vitest";
import { PREMIUM_PLANS, tierHasAccess, tierHasFeature } from "../shared/premium";

describe("NET+ premium levels", () => {
  it("lists all three levels and each higher tier includes previous benefits", () => {
    expect(PREMIUM_PLANS.map((plan) => plan.tier)).toEqual([
      "netter",
      "networker",
      "netrunner",
    ]);
    expect(tierHasFeature("networker", "profile.gif")).toBe(true);
    expect(tierHasFeature("networker", "rooms.broadcast")).toBe(true);
    expect(tierHasFeature("netter", "rooms.broadcast")).toBe(false);
    expect(tierHasFeature("netrunner", "theme.custom")).toBe(true);
  });

  it("enforces ordered tier access and denies access without an entitlement", () => {
    expect(tierHasAccess("networker", "netter")).toBe(true);
    expect(tierHasAccess("netter", "networker")).toBe(false);
    expect(tierHasAccess(null, "netter")).toBe(false);
  });
});
