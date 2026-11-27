import type { StaffPermission } from "./site-design";
export type Visibility = "public" | "followers" | "private";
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
export type NetworkStatus = {
  initialized: boolean;
  mailReady: boolean;
  mediaReady: boolean;
  anonymousAvailable: false;
  version: string;
};
/* All JSON endpoints respond with payload directly; errors use {error:string}. Base /api/network.
GET /status => NetworkStatus
POST /setup {setupKey,email,password,displayName} => {message} (never auto-verify)
POST /register {inviteToken,email,password,displayName} => {message}
POST /login {email,password} => {token,user:NetworkUser}; email field also accepts 'Docka' owner username, no owner email claimed. GET /me => {user}; POST /logout => {message}
POST /email/resend {email} and /password/forgot {email} => {message}; POST /email/verify {token} => {message}; POST /password/reset {token,password} => {message}
GET /feed => {posts:NetworkPost[]}; POST /posts {body,mediaId?,visibility} => {post}; POST /posts/:id/like => {liked,likeCount}; DELETE /posts/:id => {message}
PATCH /posts/:id {body} => {post}, permitted own post or owner content editor. Owner can remove posts for moderation; ordinary member can remove only own posts.
GET /discover?q= => {users:NetworkUser[],posts:NetworkPost[]}
GET /users/:id => {user:NetworkUser,posts:NetworkPost[]}; POST /users/:id/follow => {following}; POST /users/:id/block => {blocked}; GET /blocked => {users}; DELETE /users/:id/block => {message}
PATCH /me {displayName?,bio?,avatarId?,coverId?,theme?,profileVisibility?,messagePrivacy?} => {user}; POST /password/change {currentPassword,password} => {message}
POST /media {data:base64,mimeType:'image/jpeg'|'image/png'|'image/webp',purpose:'post'|'avatar'|'cover'} => {mediaId}; GET /media/:id => binary (Authorization Bearer required)
GET /conversations => {conversations}; POST /conversations {userId} => {conversationId}; GET /conversations/:id/messages?after= => {messages}; POST /conversations/:id/messages {body} => {message:NetworkMessage}
GET /conversations/:id/events?session=<token> => SSE new-message notifications optional; mobile may refetch message deltas while screen active, disclose this not websocket.
POST /reports {userId?,postId?,reason,details?} => {message}; GET /admin/reports => {reports}; POST /admin/reports/:id/resolve => {message}
POST /admin/invites {days} => {inviteToken,expiresAt}; GET /admin/invites => {invites}
No anonymous endpoint can set age_verified; status always anonymousAvailable:false. */
