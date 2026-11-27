import { describe, it, expect } from "vitest";
import { DEFAULT_SITE_DESIGN, type SiteDesign } from "../shared/site-design";
import {
  assertDesignMediaReferences,
  contrastRatio,
  defaultDesignState,
  publishDesignState,
  revertDesignState,
  updateDraftState,
  validateDesignUrl,
  validateSiteDesign,
} from "../server/network/design";
import type { NetworkDb } from "../server/network/db";
const copy = () =>
  JSON.parse(JSON.stringify(DEFAULT_SITE_DESIGN)) as SiteDesign;
describe("site design safe state", () => {
  it("accepts approved accessible palette and rejects unreadable colors", () => {
    expect(validateSiteDesign(copy())).toEqual(DEFAULT_SITE_DESIGN);
    const v = copy();
    v.light.text = "#FFFFFF";
    expect(() => validateSiteDesign(v)).toThrow();
    expect(contrastRatio("#B42335", "#FFFFFF")).toBeGreaterThan(4.5);
  });
  it("rejects role/style/code injection, arbitrary fonts/icons and oversized blocks", () => {
    expect(() => validateSiteDesign({ ...copy(), role: "owner" })).toThrow(
      "design_shape",
    );
    expect(() =>
      validateSiteDesign({ ...copy(), font: "url(javascript:alert(1))" }),
    ).toThrow("design_font");
    const v = copy();
    v.icons.feed = "unsafe" as never;
    expect(() => validateSiteDesign(v)).toThrow();
    const b = {
      id: "x",
      page: "feed",
      slot: "top",
      type: "button",
      title: "Go",
      url: "/",
      mediaId: null,
      icon: "link",
      height: 44,
      enabled: true,
    };
    expect(() => validateSiteDesign({ ...copy(), blocks: [b, b] })).toThrow(
      "duplicate_block_id",
    );
    expect(() =>
      validateSiteDesign({
        ...copy(),
        blocks: Array.from({ length: 41 }, (_, i) => ({ ...b, id: `x${i}` })),
      }),
    ).toThrow("blocks_limit");
  });
  it("rejects script/data/protocolrelative/credential URLs and unknown internal paths", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,test",
      "//evil.example",
      "https://a:b@evil.example",
      "/admin/moderators",
      "/(tabs)",
      "https://evil.example/path",
      "/feed",
      "/\\evil.example",
    ])
      expect(() => validateDesignUrl(url)).toThrow();
    expect(validateDesignUrl("/messages")).toBe("/messages");
    expect(
      validateDesignUrl("https://networkapp-mxwz3qgp.manus.space/path"),
    ).toBe("https://networkapp-mxwz3qgp.manus.space/path");
  });
  it("saving draft never changes published state; publish and rollback are separate immutable actions", () => {
    const initial = defaultDesignState();
    const v = copy();
    v.font = "serif";
    const saved = updateDraftState(initial, v, 0);
    expect(saved.revision).toBe(1);
    expect(saved.published.font).toBe("sans");
    expect(initial.draft.font).toBe("sans");
    const live = publishDesignState(saved, 1, "2026-11-08T00:00:00Z");
    expect(live.published.font).toBe("serif");
    expect(live.previous?.font).toBe("sans");
    const reverted = revertDesignState(live, 2);
    expect(reverted.published.font).toBe("sans");
    expect(reverted.draft.font).toBe("sans");
  });
  it("stale revision and rollback without previous are rejected", () => {
    const s = defaultDesignState();
    expect(() => updateDraftState(s, copy(), 10)).toThrow("stale_revision");
    expect(() => publishDesignState(s, 10)).toThrow("stale_revision");
    expect(() => revertDesignState(s, 0)).toThrow("no_previous_design");
  });
  it("allows shared design assets, but never post/foreign unreferenced media", async () => {
    const v = copy();
    v.blocks = [
      {
        id: "a",
        page: "feed",
        slot: "top",
        type: "image",
        title: "Banner",
        url: "",
        mediaId: 5,
        icon: "campaign",
        height: 100,
        enabled: true,
      },
    ];
    const mock = (
      state: SiteDesign,
      purpose = "design",
      ownerId = 2,
    ): NetworkDb => {
      let call = 0;
      const chain = {
        from: () => chain,
        where: () => chain,
        limit: async () =>
          call++ === 0
            ? [
                {
                  draft: JSON.stringify(state),
                  published: JSON.stringify(copy()),
                  previous: null,
                  revision: 1,
                  publishedAt: null,
                },
              ]
            : [{ id: 5, purpose, ownerId, deletedAt: null }],
      };
      return { select: () => chain } as unknown as NetworkDb;
    };
    await expect(
      assertDesignMediaReferences(mock(v), v, 1),
    ).resolves.toBeUndefined();
    await expect(
      assertDesignMediaReferences(mock(copy()), v, 1),
    ).rejects.toThrow("invalid_media_reference");
    await expect(
      assertDesignMediaReferences(mock(v, "post"), v, 1),
    ).rejects.toThrow("invalid_media_reference");
  });
});
