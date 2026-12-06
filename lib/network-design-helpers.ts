import {
  DEFAULT_SITE_DESIGN,
  DESIGN_EXTERNAL_HOSTS,
  DESIGN_FONTS,
  DESIGN_ICONS,
  DESIGN_PAGES,
  DESIGN_SLOTS,
  type DesignFont,
  type DesignIcon,
  type DesignPage,
  type DesignSlot,
  type SiteBlock,
  type SiteDesign,
  type SitePalette,
} from "../shared/site-design";
export const DESIGN_PALETTE_KEYS: Array<keyof SitePalette> = [
  "background",
  "surface",
  "elevated",
  "text",
  "muted",
  "border",
  "accent",
  "accentSoft",
  "navy",
  "success",
  "error",
  "warning",
];
export const APPROVED_DESIGN_COLORS = Array.from(
  new Set([
    ...Object.values(DEFAULT_SITE_DESIGN.light),
    ...Object.values(DEFAULT_SITE_DESIGN.dark),
  ]),
);
const BLOCK_TYPES = ["ad", "button", "image", "spacer", "divider"] as const;
const INTERNAL_PATHS = new Set([
  "/rooms",
  "/",
  "/discover",
  "/compose",
  "/messages",
  "/profile",
  "/install",
]);
type RawRecord = Record<string, unknown>;
const isRecord = (v: unknown): v is RawRecord =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isFont = (v: unknown): v is DesignFont =>
  typeof v === "string" && (DESIGN_FONTS as readonly string[]).includes(v);
const isIcon = (v: unknown): v is DesignIcon =>
  typeof v === "string" && (DESIGN_ICONS as readonly string[]).includes(v);
const isPage = (v: unknown): v is DesignPage =>
  typeof v === "string" && (DESIGN_PAGES as readonly string[]).includes(v);
const isSlot = (v: unknown): v is DesignSlot =>
  typeof v === "string" && (DESIGN_SLOTS as readonly string[]).includes(v);
const number = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const PREVIOUS_DEFAULT_RADIUS = 12;
const PREVIOUS_DEFAULT_PALETTE_VALUES: Record<
  "light" | "dark",
  Partial<SitePalette>
> = {
  light: {
    background: "#FFFFFF",
    surface: "#FCFBFF",
    elevated: "#F2F0FA",
    muted: "#5D5872",
    border: "#D9D3EA",
    accentSoft: "#EEE9FF",
    success: "#16785C",
  },
  dark: {
    background: "#0B0D16",
    surface: "#131827",
    elevated: "#1C2335",
    muted: "#B3B8CE",
    border: "#333A57",
    accent: "#A99AFF",
    accentSoft: "#282244",
    success: "#65D9AF",
  },
};
export function isApprovedDesignColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}
export function safeDesignUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  const candidate = value.trim();
  if (
    !candidate ||
    /[\s\u0000-\u001f\u007f\\<>\[\]{}]/.test(candidate) ||
    candidate.startsWith("//")
  )
    return null;
  try {
    const url = new URL(candidate, "https://network.invalid");
    if (candidate.startsWith("/"))
      return url.origin === "https://network.invalid" &&
        INTERNAL_PATHS.has(url.pathname)
        ? candidate
        : null;
    return url.protocol === "https:" &&
      (DESIGN_EXTERNAL_HOSTS as readonly string[]).includes(
        url.hostname.toLowerCase(),
      ) &&
      (!url.port || url.port === "443") &&
      url.hostname &&
      !url.username &&
      !url.password
      ? candidate
      : null;
  } catch {
    return null;
  }
}
function normalizePalette(
  value: unknown,
  fallback: SitePalette,
  previousDefaults: Partial<SitePalette>,
): SitePalette {
  const raw = isRecord(value) ? value : {};
  const result = { ...fallback };
  for (const key of DESIGN_PALETTE_KEYS) {
    if (isApprovedDesignColor(raw[key])) {
      result[key] =
        raw[key] === previousDefaults[key] ? fallback[key] : raw[key];
    }
  }
  return result;
}
export function blockTypeLabel(type: SiteBlock["type"]): string {
  return {
    ad: "Reklam yer tutucusu",
    button: "Güvenli bağlantı",
    image: "Görsel bant",
    spacer: "Boşluk",
    divider: "Ayraç",
  }[type];
}
function normalizeBlock(
  value: unknown,
  index: number,
  ids: Set<string>,
): SiteBlock | null {
  if (
    !isRecord(value) ||
    typeof value.type !== "string" ||
    !(BLOCK_TYPES as readonly string[]).includes(value.type)
  )
    return null;
  const type = value.type as SiteBlock["type"];
  const original =
    typeof value.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value.id)
      ? value.id
      : `block-${index + 1}`;
  let id = original;
  let suffix = 2;
  while (ids.has(id)) id = `${original.slice(0, 54)}-${suffix++}`;
  ids.add(id);
  return {
    id,
    page: isPage(value.page) ? value.page : "feed",
    slot: isSlot(value.slot) ? value.slot : "top",
    type,
    title:
      typeof value.title === "string" && value.title.trim()
        ? value.title.trim().slice(0, 240)
        : blockTypeLabel(type),
    url: safeDesignUrl(value.url) ?? "",
    mediaId:
      typeof value.mediaId === "number" &&
      Number.isSafeInteger(value.mediaId) &&
      value.mediaId > 0
        ? value.mediaId
        : null,
    icon: isIcon(value.icon) ? value.icon : "campaign",
    height: Math.round(
      Math.min(
        600,
        Math.max(16, number(value.height, type === "spacer" ? 24 : 120)),
      ),
    ),
    enabled: value.enabled !== false,
  };
}
export function normalizeSiteDesign(value: unknown): SiteDesign {
  const raw = isRecord(value) ? value : {};
  const icons = isRecord(raw.icons) ? raw.icons : {};
  const ids = new Set<string>();
  return {
    version: 1,
    font: isFont(raw.font) ? raw.font : DEFAULT_SITE_DESIGN.font,
    radius: Math.round(
      Math.min(
        24,
        Math.max(
          0,
          raw.radius === PREVIOUS_DEFAULT_RADIUS
            ? DEFAULT_SITE_DESIGN.radius
            : number(raw.radius, DEFAULT_SITE_DESIGN.radius),
        ),
      ),
    ),
    light: normalizePalette(
      raw.light,
      DEFAULT_SITE_DESIGN.light,
      PREVIOUS_DEFAULT_PALETTE_VALUES.light,
    ),
    dark: normalizePalette(
      raw.dark,
      DEFAULT_SITE_DESIGN.dark,
      PREVIOUS_DEFAULT_PALETTE_VALUES.dark,
    ),
    icons: {
      feed: isIcon(icons.feed) ? icons.feed : DEFAULT_SITE_DESIGN.icons.feed,
      discover: isIcon(icons.discover)
        ? icons.discover
        : DEFAULT_SITE_DESIGN.icons.discover,
      compose: isIcon(icons.compose)
        ? icons.compose
        : DEFAULT_SITE_DESIGN.icons.compose,
      messages: isIcon(icons.messages)
        ? icons.messages
        : DEFAULT_SITE_DESIGN.icons.messages,
      profile: isIcon(icons.profile)
        ? icons.profile
        : DEFAULT_SITE_DESIGN.icons.profile,
    },
    blocks: (Array.isArray(raw.blocks) ? raw.blocks : [])
      .slice(0, 40)
      .map((v, i) => normalizeBlock(v, i, ids))
      .filter((v): v is SiteBlock => v !== null),
  };
}
export function reorderDesignBlocks(
  blocks: SiteBlock[],
  fromId: string,
  toId: string,
): SiteBlock[] {
  const from = blocks.findIndex((b) => b.id === fromId),
    to = blocks.findIndex((b) => b.id === toId);
  if (from < 0 || to < 0 || from === to) return blocks;
  const next = blocks.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
export function moveDesignBlock(
  blocks: SiteBlock[],
  id: string,
  direction: -1 | 1,
): SiteBlock[] {
  const index = blocks.findIndex((b) => b.id === id);
  if (index < 0) return blocks;
  let target = index + direction;
  while (
    target >= 0 &&
    target < blocks.length &&
    (blocks[target].page !== blocks[index].page ||
      blocks[target].slot !== blocks[index].slot)
  )
    target += direction;
  if (target < 0 || target >= blocks.length) return blocks;
  return reorderDesignBlocks(blocks, id, blocks[target].id);
}
export function makeDesignBlock(
  type: SiteBlock["type"],
  page: DesignPage,
  slot: DesignSlot,
  index: number,
): SiteBlock {
  return {
    id: `block-${Date.now().toString(36)}-${index}`,
    page,
    slot,
    type,
    title: blockTypeLabel(type),
    url: type === "button" ? "/" : "",
    mediaId: null,
    icon: type === "button" ? "link" : "campaign",
    height:
      type === "spacer"
        ? 24
        : type === "divider"
          ? 16
          : type === "ad"
            ? 116
            : 140,
    enabled: true,
  };
}
