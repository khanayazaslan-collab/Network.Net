// External links are exact host allowlisted; extend only after owner review.
export const DESIGN_EXTERNAL_HOSTS = [
  "networkapp-mxwz3qgp.manus.space",
] as const;
export const DESIGN_FONTS = ["sans", "serif", "rounded"] as const;
export const DESIGN_ICONS = [
  "home",
  "search",
  "add-box",
  "chat-bubble-outline",
  "person-outline",
  "favorite-border",
  "star-outline",
  "grid-view",
  "explore",
  "forum",
  "groups",
  "photo-library",
  "send",
  "campaign",
  "link",
] as const;
export const DESIGN_PAGES = [
  "feed",
  "discover",
  "profile",
  "messages",
] as const;
export const DESIGN_SLOTS = ["top", "bottom", "sidebar"] as const;
export const STAFF_PERMISSIONS = [
  "design.edit",
  "design.publish",
  "content.moderate",
  "accounts.moderate",
  "invites.manage",
] as const;
export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];
export type DesignPage = (typeof DESIGN_PAGES)[number];
export type DesignSlot = (typeof DESIGN_SLOTS)[number];
export type DesignIcon = (typeof DESIGN_ICONS)[number];
export type DesignFont = (typeof DESIGN_FONTS)[number];
export type SitePalette = {
  background: string;
  surface: string;
  elevated: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentSoft: string;
  navy: string;
  success: string;
  error: string;
  warning: string;
};
export type SiteBlock = {
  id: string;
  page: DesignPage;
  slot: DesignSlot;
  type: "ad" | "button" | "image" | "spacer" | "divider";
  title: string;
  url: string;
  mediaId: number | null;
  icon: DesignIcon;
  height: number;
  enabled: boolean;
};
export type SiteDesign = {
  version: 1;
  font: DesignFont;
  radius: number;
  light: SitePalette;
  dark: SitePalette;
  icons: {
    feed: DesignIcon;
    discover: DesignIcon;
    compose: DesignIcon;
    messages: DesignIcon;
    profile: DesignIcon;
  };
  blocks: SiteBlock[];
};
export type DesignState = {
  draft: SiteDesign;
  published: SiteDesign;
  previous: SiteDesign | null;
  revision: number;
  publishedAt: string | null;
};
export type StaffAccount = {
  id: number;
  username: string;
  displayName: string;
  permissions: StaffPermission[];
  badgeMediaId: number | null;
  disabled: boolean;
  createdAt: string;
};
export const DEFAULT_SITE_DESIGN: SiteDesign = {
  version: 1,
  font: "sans",
  radius: 14,
  light: {
    background: "#F4F2F9",
    surface: "#FFFFFF",
    elevated: "#EFECF7",
    text: "#211D35",
    muted: "#615C70",
    border: "#DDD8E9",
    accent: "#6247D7",
    accentSoft: "#EDE8FF",
    navy: "#343064",
    success: "#147C79",
    error: "#B4234B",
    warning: "#8A5A08",
  },
  dark: {
    background: "#0C101A",
    surface: "#171E2B",
    elevated: "#20283A",
    text: "#F4F2FF",
    muted: "#B4BBD0",
    border: "#333D52",
    accent: "#B4A3FF",
    accentSoft: "#2B2545",
    navy: "#65DCEB",
    success: "#64DAD1",
    error: "#FF879A",
    warning: "#F2C56B",
  },
  icons: {
    feed: "home",
    discover: "search",
    compose: "add-box",
    messages: "chat-bubble-outline",
    profile: "person-outline",
  },
  blocks: [],
};
/* REST below /api/network, errors {error:string}.
GET /design -> {design:SiteDesign,revision:number} public presentation tokens, no private content.
GET /admin/design -> DesignState (design.edit or design.publish)
PUT /admin/design {design:SiteDesign,revision:number} -> DesignState, design.edit; 409 stale revision
POST /admin/design/publish {revision:number} -> DesignState, design.publish; 409 stale revision
POST /admin/design/revert {revision:number} -> DesignState, design.publish; last published rollback
GET /admin/moderators -> {moderators:StaffAccount[]} owner only
POST /admin/moderators {username,displayName,password,permissions:StaffPermission[],badgeMediaId?:number|null} -> {moderator:StaffAccount}, owner only
PATCH /admin/moderators/:id {permissions?:StaffPermission[],badgeMediaId?:number|null,disabled?:boolean,displayName?:string} -> {moderator:StaffAccount}, owner only
POST /media extends purpose to 'badge'|'design'; 'badge' owner only; 'design' design.edit only, normal member rejected.
Existing reports/post editor actions content.moderate. Invite routes invites.manage. All network users include optional permissions:StaffPermission[],badgeMediaId:number|null. Owner has every permission, only owner has moderators CRUD. */
