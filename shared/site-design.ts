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
  radius: 12,
  light: {
    background: "#FFFFFF",
    surface: "#FCFBFF",
    elevated: "#F2F0FA",
    text: "#211D35",
    muted: "#5D5872",
    border: "#D9D3EA",
    accent: "#6247D7",
    accentSoft: "#EEE9FF",
    navy: "#343064",
    success: "#16785C",
    error: "#B4234B",
    warning: "#8A5A08",
  },
  dark: {
    background: "#0B0D16",
    surface: "#131827",
    elevated: "#1C2335",
    text: "#F4F2FF",
    muted: "#B3B8CE",
    border: "#333A57",
    accent: "#A99AFF",
    accentSoft: "#282244",
    navy: "#65DCEB",
    success: "#65D9AF",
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
