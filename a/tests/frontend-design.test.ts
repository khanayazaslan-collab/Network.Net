import { describe, it, expect } from "vitest";
import { DEFAULT_SITE_DESIGN } from "../shared/site-design";
import {
  makeDesignBlock,
  moveDesignBlock,
  normalizeSiteDesign,
  safeDesignUrl,
} from "../lib/network-design-helpers";
describe("web design editor helpers", () => {
  it("new button/spacing blocks match server bounds", () => {
    expect(makeDesignBlock("button", "feed", "top", 1).url).toBe("/");
    expect(makeDesignBlock("divider", "feed", "top", 1).height).toBe(16);
  });
  it("keeps valid custom colors rather than silently replacing them", () => {
    expect(
      normalizeSiteDesign({
        ...DEFAULT_SITE_DESIGN,
        light: { ...DEFAULT_SITE_DESIGN.light, accent: "#A01020" },
      }).light.accent,
    ).toBe("#A01020");
  });
  it("normalizes long duplicate IDs without infinite loop or collision", () => {
    const b = makeDesignBlock("ad", "feed", "top", 1);
    b.id = "a".repeat(64);
    const n = normalizeSiteDesign({
      ...DEFAULT_SITE_DESIGN,
      blocks: [b, b, b],
    });
    expect(new Set(n.blocks.map((x) => x.id)).size).toBe(3);
    expect(n.blocks.every((x) => x.id.length <= 64)).toBe(true);
  });
  it("moves within selected page/slot, skipping other page blocks", () => {
    const a = makeDesignBlock("ad", "feed", "top", 1),
      b = makeDesignBlock("ad", "profile", "top", 2),
      c = makeDesignBlock("ad", "feed", "top", 3);
    expect(moveDesignBlock([a, b, c], c.id, -1).map((v) => v.id)).toEqual([
      c.id,
      a.id,
      b.id,
    ]);
  });
  it("only permits safe exact internal paths or HTTPS", () => {
    for (const u of [
      "//bad.example",
      "javascript:1",
      "/admin/moderators",
      "/(tabs)",
      "https://user:pass@example.com",
      "https://evil.example/path",
    ])
      expect(safeDesignUrl(u)).toBeNull();
    expect(safeDesignUrl("/discover")).toBe("/discover");
  });
});
