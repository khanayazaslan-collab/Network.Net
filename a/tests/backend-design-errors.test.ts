import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_DESIGN } from "../shared/site-design";
import {
  DesignValidationError,
  validateSiteDesign,
} from "../server/network/design";
import { designReasonMessage } from "../lib/network-helpers";

function reasonOf(design: unknown): string | null {
  try {
    validateSiteDesign(design);
    return null;
  } catch (error) {
    return error instanceof DesignValidationError ? error.reason : "other";
  }
}

describe("tasarım doğrulama nedenleri", () => {
  it("varsayılan tasarım geçerlidir", () => {
    expect(reasonOf(DEFAULT_SITE_DESIGN)).toBeNull();
  });

  it("neredeyse aynı metin/zemin renklerini kontrast nedeniyle reddeder", () => {
    const bad = {
      ...DEFAULT_SITE_DESIGN,
      light: { ...DEFAULT_SITE_DESIGN.light, text: "#F5F5F5" },
    };
    expect(reasonOf(bad)).toBe("light_text_contrast");
  });

  it("orta kontrastlı (3:1 üstü) renkleri artık kabul eder", () => {
    const ok = {
      ...DEFAULT_SITE_DESIGN,
      light: { ...DEFAULT_SITE_DESIGN.light, muted: "#767676", accent: "#D14A5A" },
    };
    expect(reasonOf(ok)).toBeNull();
  });

  it("/rooms iç bağlantısını kabul eder", () => {
    const design = {
      ...DEFAULT_SITE_DESIGN,
      blocks: [
        {
          id: "oda-butonu",
          page: "feed",
          slot: "top",
          type: "button",
          title: "Odalar",
          url: "/rooms",
          mediaId: null,
          icon: "forum",
          height: 48,
          enabled: true,
        },
      ],
    };
    expect(reasonOf(design)).toBeNull();
  });

  it("nedenleri Türkçeye çevirir", () => {
    expect(designReasonMessage("dark_muted_contrast")).toContain("koyu tema");
    expect(designReasonMessage("unapproved_external_host")).toContain("dış site");
  });
});
