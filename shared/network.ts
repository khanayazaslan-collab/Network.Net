import type { StaffPermission } from "./site-design";
import type { PremiumTier } from "./premium";
export type Visibility = "public" | "followers" | "private";
export const NETWORK_CATEGORIES = [
  { slug: "general", label: "Genel" },
  { slug: "technology", label: "Teknoloji" },
  { slug: "art", label: "Sanat" },
  { slug: "culture", label: "Kültür" },
  { slug: "science", label: "Bilim" },
  { slug: "sports", label: "Spor" },
  { slug: "travel", label: "Seyahat" },
  { slug: "food", label: "Yemek" },
  { slug: "lifestyle", label: "Yaşam" },
] as const;
export type NetworkCategorySlug = (typeof NETWORK_CATEGORIES)[number]["slug"];
export type NetworkUser = {
  id: number;
  email?: string;
  username?: string;
  displayName: string;
  bio: string;
  avatarId: number | null;
  coverId: number | null;
  theme: "light" | "dark";
  profileVisibility: "public" | "private";
  messagePrivacy: "members" | "followers";
  role: "member" | "admin" | "owner" | "moderator";
  permissions?: StaffPermission[];
  badgeMediaId?: number | null;
  emailVerified: boolean;
  ownerBadge?: boolean;
  premiumUnlimited?: boolean;
  premiumTier?: PremiumTier | null;
  premiumExpiresAt?: string | null;
  canUseAnimatedProfileMedia?: boolean;
  canEditContent?: boolean;
  following?: boolean;
  restricted?: boolean;
  followerCount?: number;
  followingCount?: number;
};
export type NetworkPost = {
  id: number;
  author: NetworkUser;
  body: string;
  mediaId: number | null;
  mediaKind?: "image" | "video";
  visibility: Visibility;
  createdAt: string;
  liked: boolean;
  likeCount: number;
  categories: NetworkCategorySlug[];
};
export type NetworkConversation = {
  id: number;
  other: NetworkUser;
  lastMessage: string | null;
  updatedAt: string;
};
export type NetworkMessage = {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
};
export type NetworkComment = {
  id: number;
  authorId: number;
  authorName: string;
  body: string;
  createdAt: string;
};
export type NetworkNotification = {
  id: number;
  kind: "message" | "like" | "comment" | "follow" | "call" | "update" | "event";
  entityId: number | null;
  actorId: number | null;
  actorName: string | null;
  createdAt: string;
  readAt: string | null;
};
export type NetworkSharedFeed = {
  id: number;
  name: string;
  description: string;
  ownerId: number;
  status: "invited" | "active";
  createdAt: string;
};
export type NetworkSharedFeedActivity = {
  id: number;
  feedId: number;
  creatorId: number;
  kind: "poll" | "event";
  title: string;
  details: string;
  options: string[];
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  counts: Record<string, number>;
  ownResponse: string | null;
};
export type NetworkFeedMode = "recommended" | "chronological";
export type NetworkFeedCategoryPreference = {
  slug: NetworkCategorySlug;
  preference: "more" | "less";
  expiresAt: string;
};
export type NetworkClubPromptResponse = {
  id: number;
  accountId: number;
  displayName: string;
  body: string;
  createdAt: string;
};
export type NetworkClubPrompt = {
  id: number;
  clubId: number;
  creatorId: number;
  title: string;
  prompt: string;
  startsAt: string;
  endsAt: string;
  responseCount: number;
  ownResponse: string | null;
  responses: NetworkClubPromptResponse[];
};
export type NetworkClubEvent = {
  id: number;
  clubId: number;
  creatorId: number;
  title: string;
  description: string;
  location: string;
  mediaId: number | null;
  startsAt: string;
  endsAt: string | null;
  goingCount: number;
  interestedCount: number;
  ownRsvp: "going" | "interested" | null;
};
export type NetworkBoardItem = {
  id: number;
  addedBy: number;
  addedByName: string;
  postId: number | null;
  url: string | null;
  title: string;
  note: string;
  createdAt: string;
};
export type NetworkStatus = {
  databaseReady: boolean;
  initialized: boolean;
  mailReady: boolean;
  captchaRequired: boolean;
  captchaReady: boolean;
  mediaReady: boolean;
  anonymousAvailable: false;
  version: string;
};
/* All JSON endpoints respond with payload directly; errors use {error:string}. Base /api/network.
GET /status => NetworkStatus
POST /setup {setupKey,email,password,displayName} => {message} (never auto-verify)
POST /register {inviteToken?,email,password,displayName} => {message}; inviteToken is optional
POST /login {email,password} => {user:NetworkUser, token?}; web gets HttpOnly session cookie + csrfToken (no token in body), mobile gets token; email field also accepts 'Docka' owner username, no owner email claimed. GET /me => {user}; POST /logout => {message}
POST /email/resend {email} and /password/forgot {email} => {message}; POST /email/verify {email,code} => {message} (6 digit, one-time, 10 minute expiry); POST /password/reset {token,password} => {message}
GET /feed => ranked followed-author posts {posts:NetworkPost[]}; POST /posts {body,mediaId?,visibility,categories?} => {post}; POST /posts/:id/view {dwellMs} and POST /posts/:id/click record ranking signals; POST /posts/:id/like => {liked,likeCount}; DELETE /posts/:id => {message}
PATCH /posts/:id {body} => {post}, permitted own post or owner content editor. Owner can remove posts for moderation; ordinary member can remove only own posts.
GET /discover?q= => {users:NetworkUser[],posts:NetworkPost[]}
GET /users/:id => {user:NetworkUser,posts:NetworkPost[]}; POST /users/:id/follow => {following}; POST /users/:id/block => {blocked}; GET /blocked => {users}; DELETE /users/:id/block => {message}
PATCH /me {displayName?,bio?,avatarId?,coverId?,theme?,profileVisibility?,messagePrivacy?} => {user}; POST /password/change {currentPassword,password} => {message}
POST /media {data:base64,mimeType:'image/jpeg'|'image/png'|'image/webp',purpose:'post'|'avatar'|'cover'} => {mediaId}; GET /media/:id => binary (Bearer token on mobile, HttpOnly session cookie on web)
GET /conversations => {conversations}; POST /conversations {userId} => {conversationId}; GET /conversations/:id/messages?after= => {messages}; POST /conversations/:id/messages {body} => {message:NetworkMessage}
GET /conversations/:id/events?session=<token> => SSE new-message notifications optional; mobile may refetch message deltas while screen active, disclose this not websocket.
POST /reports {userId?,postId?,reason,details?} => {message}; GET /admin/reports => {reports}; POST /admin/reports/:id/resolve => {message}
POST /beta-feedback {category:'bug'|'idea'|'usability'|'other',message}; GET /beta-feedback/mine => {feedback}; GET /admin/beta-feedback and PATCH /admin/beta-feedback/:id {status} are Docka-owner-only.
GET /clubs/:id/events => {events}; POST /clubs/:id/events {title,description,location,mediaId?,startsAt,endsAt?}; PUT /club-events/:id/rsvp {status:'going'|'interested'|'none'}; DELETE /club-events/:id.
POST /admin/invites {days} => {inviteToken,expiresAt}; GET /admin/invites => {invites}
No anonymous endpoint can set age_verified; status always anonymousAvailable:false. */
