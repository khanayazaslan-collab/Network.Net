import Constants from "expo-constants";
import { Platform } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";
import type {
  NetworkConversation,
  NetworkComment,
  NetworkMessage,
  NetworkNotification,
  NetworkPost,
  NetworkStatus,
  NetworkUser,
  Visibility,
  NetworkSharedFeed,
  NetworkClubPrompt,
  NetworkBoardItem,
  NetworkClubEvent,
  NetworkSharedFeedActivity,
} from "@shared/network";
import type { DesignState, SiteDesign } from "@shared/site-design";
import { clearNetworkToken, getNetworkToken } from "./network-auth-storage";
import {
  apiErrorMessage,
  NetworkApiError,
  normalizeApiBaseUrl,
  parseNetworkToken,
} from "./network-helpers";
import { validatePickedBase64 } from "./network-media-helpers";
import { BYTES_PER_MB, MAX_POST_IMAGE_BYTES } from "@shared/media-limits";
export {
  apiErrorMessage,
  NetworkApiError,
  normalizeApiBaseUrl,
  parseNetworkToken,
} from "./network-helpers";

const MAX_IMAGE_BYTES = MAX_POST_IMAGE_BYTES;
const NETWORK_PREFIX = "/api/network";

type RequestOptions = RequestInit & { skipAuthCleanup?: boolean };

function runtimeApiBase(): string {
  if (Platform.OS === "web") return "";
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const configured =
    extra.apiBaseUrl ?? process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
  return typeof configured === "string" ? configured : "";
}

function nativeDevelopmentApiBase(): string {
  if (Platform.OS === "web") return "";
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return "";
  try {
    const hostname = new URL(`http://${hostUri}`).hostname;
    const host =
      hostname === "localhost" || hostname === "127.0.0.1"
        ? Platform.OS === "android"
          ? "10.0.2.2"
          : "localhost"
        : hostname;
    return `http://${host}:3000`;
  } catch {
    return "";
  }
}

async function storedCustomBase(): Promise<string> {
  try {
    const AsyncStorage = (
      await import("@react-native-async-storage/async-storage")
    ).default;
    return (await AsyncStorage.getItem("network.api-base-url")) ?? "";
  } catch {
    return "";
  }
}

export async function getNetworkApiBaseUrl(): Promise<string> {
  const custom = await storedCustomBase();
  if (custom) {
    try {
      return normalizeApiBaseUrl(custom, false);
    } catch {
      // An invalid saved value must not prevent checking the runtime fallback.
    }
  }
  const runtime = runtimeApiBase();
  if (runtime) {
    try {
      return normalizeApiBaseUrl(runtime, false);
    } catch {
      if (Platform.OS !== "web") return "";
    }
  }
  // On web, keep API calls on the page's own origin. This lets localhost
  // development use localhost and a deployed web app share its production API
  // with the native app, without sending users back to their own localhost.
  if (Platform.OS === "web") return "";
  const developmentBase = nativeDevelopmentApiBase();
  if (developmentBase) return developmentBase;
  return "http://localhost:3000";
}

export async function saveCustomApiBaseUrl(value: string): Promise<string> {
  const normalized = normalizeApiBaseUrl(value, false);
  const AsyncStorage = (
    await import("@react-native-async-storage/async-storage")
  ).default;
  await AsyncStorage.setItem("network.api-base-url", normalized);
  return normalized;
}

export async function clearCustomApiBaseUrl(): Promise<void> {
  const AsyncStorage = (
    await import("@react-native-async-storage/async-storage")
  ).default;
  await AsyncStorage.removeItem("network.api-base-url");
}

// Web'de oturum HttpOnly çerezle yürür; durum değiştiren isteklerde sunucunun
// beklediği CSRF belirteci buradan eklenir (çerezden okunur, sır değildir).
const NETWORK_CSRF_HEADER = "x-network-csrf";
const NETWORK_CSRF_COOKIE = "network_csrf";

function webCsrfToken(): string | null {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (!name) continue;
    if (name === NETWORK_CSRF_COOKIE || name === `__Host-${NETWORK_CSRF_COOKIE}`) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Çerez okunamadığı durumlar için bellek içi yedek (yalnızca sekme ömrü).
let cachedCsrfToken: string | null = null;

export function setCachedCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
}

async function networkUrl(path: string): Promise<string> {
  const base = await getNetworkApiBaseUrl();
  if (Platform.OS !== "web" && !base) {
    throw new NetworkApiError(
      "Sunucu adresi henüz yayınlanmadı. Giriş ekranındaki Sunucu bağlantısını ayarla seçeneğinden kalıcı HTTPS adresini ekleyin.",
      0,
      "API_NOT_CONFIGURED",
    );
  }
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${NETWORK_PREFIX}${cleanPath}`;
}

export async function networkRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const url = await networkUrl(path);
  const headers = new Headers(options.headers);
  // The stable free ngrok URL displays an interstitial to non-browser clients
  // unless they opt out. This is harmless on other API hosts.
  if (Platform.OS !== "web") headers.set("ngrok-skip-browser-warning", "true");
  if (
    !headers.has("Content-Type") &&
    options.body &&
    typeof options.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }
  const token = await getNetworkToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const method = (options.method ?? "GET").toUpperCase();
  if (Platform.OS === "web" && STATE_CHANGING.has(method) && !headers.has(NETWORK_CSRF_HEADER)) {
    const csrf = webCsrfToken() ?? cachedCsrfToken;
    if (csrf) headers.set(NETWORK_CSRF_HEADER, csrf);
  }
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new NetworkApiError(
      "Sunucuya ulaşılamadı. İnternet bağlantısını ve API adresini kontrol edin.",
      0,
      "NETWORK_ERROR",
    );
  }
  if (response.status === 401 && !options.skipAuthCleanup)
    await clearNetworkToken();
  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let message = `İstek başarısız oldu (${response.status}).`;
    try {
      if (contentType.includes("json")) {
        const payload = (await response.json()) as { error?: string };
        if (payload.error) message = payload.error;
      } else {
        const text = await response.text();
        if (text) message = text;
      }
    } catch {
      // Keep the safe status message.
    }
    throw new NetworkApiError(message, response.status);
  }
  if (response.status === 204) return {} as T;
  if (contentType.includes("json")) return (await response.json()) as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export async function getNetworkStatus() {
  return networkRequest<NetworkStatus>("/status");
}

export async function getMe() {
  return networkRequest<{ user: NetworkUser }>("/me");
}

export async function login(email: string, password: string) {
  // Web'de sunucu belirteci gövdede döndürmez (HttpOnly çerez kullanılır),
  // bu yüzden token isteğe bağlıdır.
  return networkRequest<{ token?: string; csrfToken?: string; user: NetworkUser }>("/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function register(input: {
  inviteToken?: string;
  captchaToken?: string;
  email: string;
  password: string;
  displayName: string;
}) {
  return networkRequest<{ message: string }>("/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function setup(input: {
  setupKey: string;
  email: string;
  password: string;
  displayName: string;
}) {
  return networkRequest<{ message: string }>("/setup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function logout() {
  return networkRequest<{ message: string }>("/logout", {
    method: "POST",
    skipAuthCleanup: true,
  });
}

export async function feed(options: { mode?: "recommended" | "chronological"; before?: number } = {}) {
  const query = new URLSearchParams();
  if (options.mode) query.set("mode", options.mode);
  if (options.before) query.set("before", String(options.before));
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : "";
  return networkRequest<{ posts: NetworkPost[]; nextCursor: number | null }>(`/feed${suffix}`);
}

export async function getFeedPreferences() {
  return networkRequest<{ mode: "recommended" | "chronological"; categories: Array<{ slug: string; preference: "more" | "less"; expiresAt: string }> }>("/feed/preferences");
}

export async function saveFeedPreferences(input: {
  mode?: "recommended" | "chronological";
  categories?: Array<{ slug: string; preference: "more" | "less" | null; days?: number }>;
}) {
  return networkRequest<{ saved: boolean }>("/feed/preferences", { method: "PATCH", body: JSON.stringify(input) });
}

export async function listSharedFeeds() {
  return networkRequest<{ feeds: NetworkSharedFeed[] }>("/shared-feeds");
}

export async function listSharedFeedInvitations() {
  return networkRequest<{ invitations: Array<Pick<NetworkSharedFeed, "id" | "name" | "description" | "ownerId">> }>("/shared-feeds/invitations");
}

export async function createSharedFeed(input: { name: string; description: string; categorySlugs: string[]; inviteAccountIds: number[] }) {
  return networkRequest<{ feedId: number }>("/shared-feeds", { method: "POST", body: JSON.stringify(input) });
}

export async function deleteSharedFeed(feedId: number) {
  return networkRequest<{ deleted: boolean }>(`/shared-feeds/${feedId}`, { method: "DELETE" });
}

export async function acceptSharedFeed(feedId: number) {
  return networkRequest<{ joined: boolean }>(`/shared-feeds/${feedId}/accept`, { method: "POST" });
}

export async function getSharedFeedPosts(feedId: number, before?: number) {
  const suffix = before ? `?before=${encodeURIComponent(String(before))}` : "";
  return networkRequest<{ posts: NetworkPost[]; nextCursor: number | null }>(`/shared-feeds/${feedId}/posts${suffix}`);
}

export async function getSharedFeedActivities(feedId: number) {
  return networkRequest<{ activities: NetworkSharedFeedActivity[] }>(`/shared-feeds/${feedId}/activities`);
}

export async function createSharedFeedActivity(feedId: number, input: { kind: "poll"; title: string; details: string; options: string[] } | { kind: "event"; title: string; details: string; startsAt: string; endsAt?: string | null }) {
  return networkRequest<{ activityId: number }>(`/shared-feeds/${feedId}/activities`, { method: "POST", body: JSON.stringify(input) });
}

export async function respondSharedFeedActivity(activityId: number, response: string) {
  return networkRequest<{ saved: boolean }>(`/shared-feed-activities/${activityId}/response`, { method: "PUT", body: JSON.stringify({ response }) });
}

export async function getClubPrompt(clubId: number) {
  return networkRequest<{ prompt: NetworkClubPrompt | null }>(`/clubs/${clubId}/prompt`);
}

export async function createClubPrompt(clubId: number, title: string, prompt: string) {
  return networkRequest<{ promptId: number }>(`/clubs/${clubId}/prompts`, { method: "POST", body: JSON.stringify({ title, prompt }) });
}

export async function answerClubPrompt(promptId: number, body: string) {
  return networkRequest<{ saved: boolean }>(`/club-prompts/${promptId}/responses`, { method: "POST", body: JSON.stringify({ body }) });
}

export async function getSharedBoard(scopeType: "club" | "conversation", scopeId: number) {
  return networkRequest<{ board: { id: number; title: string; scopeType: "club" | "conversation"; scopeId: number } | null; items: NetworkBoardItem[] }>(`/boards/${scopeType}/${scopeId}`);
}

export async function addSharedBoardItem(scopeType: "club" | "conversation", scopeId: number, input: { postId?: number; url?: string; title: string; note?: string }) {
  return networkRequest<{ itemId: number }>(`/boards/${scopeType}/${scopeId}/items`, { method: "POST", body: JSON.stringify(input) });
}

export async function removeSharedBoardItem(scopeType: "club" | "conversation", scopeId: number, itemId: number) {
  return networkRequest<{ removed: boolean }>(`/boards/${scopeType}/${scopeId}/items/${itemId}`, { method: "DELETE" });
}

export async function notifyAndroidUpdate(version: string, message: string) {
  return networkRequest<{ notifiedAccounts: number; androidDevices: number; acceptedPushes: number }>("/admin/updates/notify", {
    method: "POST",
    body: JSON.stringify({ version, message }),
  });
}

export type NetworkClub = {
  id: number;
  name: string;
  description: string;
  createdBy: number;
  memberCount: number;
  role: "owner" | "moderator" | "member" | "admin" | null;
  locked: boolean;
};
export type NetworkClubMember = {
  accountId: number;
  displayName: string;
  role: "owner" | "moderator" | "member";
  joinedAt: string;
};
export type NetworkClubChannel = {
  id: number;
  clubId: number;
  name: string;
  kind: "text" | "voice" | "video";
  category: string;
  accessRole: "member" | "moderator" | "owner";
  position: number;
};
export type NetworkClubMessage = {
  id: number;
  senderId: number;
  senderName: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
};

export const listClubs = () => networkRequest<{ clubs: NetworkClub[] }>("/clubs");
export const createClub = (name: string, description: string, password?: string) =>
  networkRequest<{ clubId: number }>("/clubs", {
    method: "POST",
    body: JSON.stringify({ name, description, ...(password ? { password } : {}) }),
  });
export const joinClub = (clubId: number, password?: string) =>
  networkRequest<{ joined: boolean }>(`/clubs/${clubId}/join`, { method: "POST", body: JSON.stringify(password ? { password } : {}) });
export const getClub = (clubId: number) =>
  networkRequest<{ club: NetworkClub; channels: NetworkClubChannel[]; members: NetworkClubMember[]; role: NetworkClub["role"] }>(`/clubs/${clubId}`);
export const updateClub = (clubId: number, input: { name: string; description: string; password?: string }) =>
  networkRequest<{ updated: boolean }>(`/clubs/${clubId}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteClub = (clubId: number) =>
  networkRequest<{ deleted: boolean }>(`/clubs/${clubId}`, { method: "DELETE" });
export const deleteClubChannel = (clubId: number, channelId: number) =>
  networkRequest<{ deleted: boolean }>(`/clubs/${clubId}/channels/${channelId}`, { method: "DELETE" });
export const updateClubChannel = (clubId: number, channelId: number, input: { name: string; category: string; accessRole: "member" | "moderator" | "owner" }) =>
  networkRequest<{ updated: boolean }>(`/clubs/${clubId}/channels/${channelId}`, { method: "PATCH", body: JSON.stringify(input) });
export const removeClubMember = (clubId: number, accountId: number) =>
  networkRequest<{ removed: boolean }>(`/clubs/${clubId}/members/${accountId}`, { method: "DELETE" });
export const setClubMemberRole = (clubId: number, accountId: number, role: "member" | "moderator") =>
  networkRequest<{ updated: boolean }>(`/clubs/${clubId}/members/${accountId}/role`, { method: "PATCH", body: JSON.stringify({ role }) });
export const createClubChannel = (clubId: number, name: string, kind: "text" | "voice" | "video", category = "Genel", accessRole: "member" | "moderator" | "owner" = "member") =>
  networkRequest<{ channelId: number }>(`/clubs/${clubId}/channels`, {
    method: "POST",
    body: JSON.stringify({ name, kind, category, accessRole }),
  });
export const getClubChannelMessages = (channelId: number, after = 0) =>
  networkRequest<{ messages: NetworkClubMessage[] }>(`/club-channels/${channelId}/messages?after=${after}`);
export const sendClubChannelMessage = (channelId: number, body: string) =>
  networkRequest<{ message: NetworkClubMessage }>(`/club-channels/${channelId}/messages`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
export const deleteClubChannelMessage = (channelId: number, messageId: number) =>
  networkRequest<{ deleted: boolean }>(`/club-channels/${channelId}/messages/${messageId}`, { method: "DELETE" });
export const pinClubChannelMessage = (channelId: number, messageId: number, pinned: boolean) =>
  networkRequest<{ updated: boolean }>(`/club-channels/${channelId}/messages/${messageId}/pin`, { method: "PATCH", body: JSON.stringify({ pinned }) });

export const getPostComments = (postId: number) =>
  networkRequest<{ comments: NetworkComment[] }>(`/posts/${postId}/comments`);

export const addPostComment = (postId: number, body: string) =>
  networkRequest<{ comment: NetworkComment }>(`/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
export const deletePostComment = (postId: number, commentId: number) =>
  networkRequest<{ deleted: boolean }>(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" });

export const getNotifications = () =>
  networkRequest<{ notifications: NetworkNotification[] }>("/notifications");

export const markNotificationsRead = () =>
  networkRequest<{ ok: boolean }>("/notifications/read", { method: "PATCH" });

export const registerPushToken = (
  token: string,
  platform: "ios" | "android",
  soundEnabled = false,
  notificationPreferences?: { enabled: Record<string, boolean>; sounds: Record<string, boolean>; quietStart: string | null; quietEnd: string | null },
) =>
  networkRequest<{ ok: boolean }>("/notifications/push-token", {
    method: "POST",
    body: JSON.stringify({ token, platform, soundEnabled, ...(notificationPreferences ? { notificationPreferences, quietStart: notificationPreferences.quietStart, quietEnd: notificationPreferences.quietEnd } : {}) }),
  });

export const removePushToken = (token: string) =>
  networkRequest<{ ok: boolean }>("/notifications/push-token", {
    method: "DELETE",
    body: JSON.stringify({ token }),
  });

export async function myPosts(before?: number) {
  const suffix = before ? `?before=${encodeURIComponent(String(before))}` : "";
  return networkRequest<{
    posts: NetworkPost[];
    nextCursor: number | null;
  }>(`/me/posts${suffix}`);
}

export async function discover(query: string) {
  return networkRequest<{ users: NetworkUser[]; posts: NetworkPost[] }>(
    `/discover?q=${encodeURIComponent(query)}`,
  );
}

export async function getUser(id: number) {
  return networkRequest<{ user: NetworkUser; posts: NetworkPost[] }>(
    `/users/${id}`,
  );
}

export async function getConversations() {
  return networkRequest<{ conversations: NetworkConversation[] }>(
    "/conversations",
  );
}

export async function getMessages(
  conversationId: number,
  after?: number,
  signal?: AbortSignal,
) {
  const suffix = after ? `?after=${after}` : "";
  return networkRequest<{ messages: NetworkMessage[] }>(
    `/conversations/${conversationId}/messages${suffix}`,
    { signal },
  );
}

export async function uploadMedia(
  data: string,
  mimeType:
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "image/gif"
    | "video/mp4"
    | "video/webm",
  purpose: "post" | "avatar" | "cover" | "design" | "badge",
) {
  return networkRequest<{ mediaId: number }>("/media", {
    method: "POST",
    body: JSON.stringify({ data, mimeType, purpose }),
  });
}

export async function getPublishedSiteDesign() {
  return networkRequest<{ design: SiteDesign; revision: number }>("/design", {
    skipAuthCleanup: true,
  });
}

export async function getAdminSiteDesign() {
  return networkRequest<DesignState>("/admin/design");
}

export async function saveAdminSiteDesign(
  design: SiteDesign,
  revision: number,
) {
  return networkRequest<DesignState>("/admin/design", {
    method: "PUT",
    body: JSON.stringify({ design, revision }),
  });
}

export async function publishAdminSiteDesign(revision: number) {
  return networkRequest<DesignState>("/admin/design/publish", {
    method: "POST",
    body: JSON.stringify({ revision }),
  });
}

export async function revertAdminSiteDesign(revision: number) {
  return networkRequest<DesignState>("/admin/design/revert", {
    method: "POST",
    body: JSON.stringify({ revision }),
  });
}

export async function createPost(
  body: string,
  visibility: Visibility,
  mediaId?: number,
  categories: string[] = ["general"],
) {
  return networkRequest<{ post: NetworkPost }>("/posts", {
    method: "POST",
    body: JSON.stringify({ body, visibility, mediaId, categories }),
  });
}

export async function trackPostView(postId: number, dwellMs: number) {
  return networkRequest<{ message: string }>(`/posts/${postId}/view`, {
    method: "POST",
    body: JSON.stringify({ dwellMs }),
  });
}

export async function trackPostClick(postId: number) {
  return networkRequest<{ message: string }>(`/posts/${postId}/click`, {
    method: "POST",
  });
}

export async function updatePost(id: number, body: string) {
  return networkRequest<{ post: NetworkPost }>(`/posts/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
}

export async function toggleLike(id: number) {
  return networkRequest<{ liked: boolean; likeCount: number }>(
    `/posts/${id}/like`,
    { method: "POST" },
  );
}

export async function deletePost(id: number) {
  return networkRequest<{ message: string }>(`/posts/${id}`, {
    method: "DELETE",
  });
}

export async function followUser(id: number) {
  return networkRequest<{ following: boolean }>(`/users/${id}/follow`, {
    method: "POST",
  });
}

export async function blockUser(id: number) {
  return networkRequest<{ blocked: boolean }>(`/users/${id}/block`, {
    method: "POST",
  });
}

export async function unblockUser(id: number) {
  return networkRequest<{ message: string }>(`/users/${id}/block`, {
    method: "DELETE",
  });
}

export async function getBlockedUsers() {
  return networkRequest<{ users: NetworkUser[] }>("/blocked");
}

export async function patchMe(
  input: Partial<
    Pick<
      NetworkUser,
      | "displayName"
      | "bio"
      | "avatarId"
      | "coverId"
      | "theme"
      | "profileVisibility"
      | "messagePrivacy"
    >
  >,
) {
  return networkRequest<{ user: NetworkUser }>("/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function changePassword(
  currentPassword: string,
  password: string,
) {
  return networkRequest<{ message: string }>("/password/change", {
    method: "POST",
    body: JSON.stringify({ currentPassword, password }),
  });
}

export async function sendMessage(
  conversationId: number,
  body: string,
  signal?: AbortSignal,
) {
  return networkRequest<{ message: NetworkMessage }>(
    `/conversations/${conversationId}/messages`,
    { method: "POST", body: JSON.stringify({ body }), signal },
  );
}

export const startDirectCall = (conversationId: number, kind: "voice" | "video") =>
  networkRequest<{ roomId: string }>(`/conversations/${conversationId}/calls`, {
    method: "POST",
    body: JSON.stringify({ kind }),
  });

export async function startConversation(userId: number) {
  return networkRequest<{ conversationId: number }>("/conversations", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function report(input: {
  userId?: number;
  postId?: number;
  reason: string;
  details?: string;
}) {
  return networkRequest<{ message: string }>("/reports", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function submitBetaFeedback(category: "bug" | "idea" | "usability" | "other", message: string) {
  return networkRequest<{ message: string }>("/beta-feedback", { method: "POST", body: JSON.stringify({ category, message }) });
}

export async function getMyBetaFeedback() {
  return networkRequest<{ feedback: Array<{ id: number; category: "bug" | "idea" | "usability" | "other"; message: string; status: "open" | "reviewing" | "resolved"; createdAt: string; updatedAt: string }> }>("/beta-feedback/mine");
}

export async function getBetaFeedback() {
  return networkRequest<{ feedback: Array<{ id: number; accountId: number; displayName: string; username: string | null; category: "bug" | "idea" | "usability" | "other"; message: string; status: "open" | "reviewing" | "resolved"; createdAt: string; updatedAt: string }> }>("/admin/beta-feedback");
}

export async function updateBetaFeedback(id: number, status: "open" | "reviewing" | "resolved") {
  return networkRequest<{ message: string }>(`/admin/beta-feedback/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
}

export async function searchAdminAccounts(query: string) {
  return networkRequest<{ accounts: Array<{ id: number; displayName: string; username: string | null; role: "member" | "admin" | "owner" | "moderator"; disabled: boolean; createdAt: string }> }>(`/admin/accounts?q=${encodeURIComponent(query)}`);
}

export async function moderateAccount(id: number, action: "freeze" | "ban" | "restore", reason: string) {
  return networkRequest<{ suspended: boolean; action: "freeze" | "ban" | "restore" }>(`/admin/accounts/${id}/suspension`, { method: "PATCH", body: JSON.stringify({ action, reason }) });
}

export async function getAccountModerationActions() {
  return networkRequest<{ actions: Array<{ id: number; targetName: string; action: "suspend" | "freeze" | "ban" | "restore"; reason: string; actorName: string | null; createdAt: string }> }>("/admin/account-actions");
}

export type YilanLeaderboardEntry = { accountId: number; displayName: string; username: string | null; bestScore: number; totalPoints: number; gamesPlayed: number };

export async function getYilanLeaderboard(limit = 20) {
  return networkRequest<{ leaderboard: YilanLeaderboardEntry[] }>(`/games/yilan/leaderboard?limit=${limit}`);
}

export async function submitYilanScore(score: number, durationSeconds: number) {
  return networkRequest<{ saved: boolean; score: number }>("/games/yilan/score", { method: "POST", body: JSON.stringify({ score, durationSeconds }) });
}

export type NetworkGameId = "yilan" | "tabu" | "network-race";
export type NetworkGameLeaderboardEntry = YilanLeaderboardEntry;

export async function getGameLeaderboard(game: NetworkGameId, limit = 10) {
  return networkRequest<{ leaderboard: NetworkGameLeaderboardEntry[] }>(
    `/games/leaderboard?game=${encodeURIComponent(game)}&limit=${limit}`,
  );
}

export async function submitNetworkGameScore(
  game: NetworkGameId,
  score: number,
  durationSeconds: number,
) {
  return networkRequest<{ saved: boolean; game: NetworkGameId; score: number }>(
    `/games/${game}/score`,
    { method: "POST", body: JSON.stringify({ score, durationSeconds }) },
  );
}

export type TabuRoomListItem = {
  id: string;
  code: string;
  mode: "team" | "club";
  clubId: number | null;
  hostId: number;
  stage: "lobby" | "playing" | "finished";
  rounds: 1 | 2;
  category: string;
  playerCount: number;
  maxPlayers: number;
  players: Array<{ accountId: number; displayName: string; team: "A" | "B" }>;
};

export type TabuRoomState = Omit<TabuRoomListItem, "players"> & {
  players: Array<TabuRoomListItem["players"][number] & { isHost: boolean }>;
  totalTurns: number;
  turn: number;
  turnTeam: "A" | "B" | null;
  narratorId: number | null;
  deadlineAt: number | null;
  myTeam: "A" | "B";
  isHost: boolean;
  scores: { A: number; B: number };
  card: { category: string; word: string; forbidden: string[] } | null;
  scoreSaveState: "pending" | "saved" | "failed";
};

export async function createTabuRoom(input: {
  mode: "team" | "club";
  clubId?: number;
  rounds: 1 | 2;
  category: string;
}) {
  return networkRequest<{ room: TabuRoomListItem; ticket: string }>("/games/tabu/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function joinTabuRoom(code: string, team?: "A" | "B") {
  return networkRequest<{ room: TabuRoomListItem; ticket: string }>(
    "/games/tabu/rooms/join",
    { method: "POST", body: JSON.stringify({ code, team }) },
  );
}

export async function getTabuRoom(roomId: string) {
  return networkRequest<{ room: TabuRoomState }>(`/games/tabu/rooms/${encodeURIComponent(roomId)}`);
}

export async function getTabuRoomTicket(roomId: string) {
  return networkRequest<{ ticket: string }>(
    `/games/tabu/rooms/${encodeURIComponent(roomId)}/ticket`,
    { method: "POST" },
  );
}

export async function leaveTabuRoom(roomId: string) {
  return networkRequest<{ ok: boolean }>(
    `/games/tabu/rooms/${encodeURIComponent(roomId)}/leave`,
    { method: "POST" },
  );
}

export async function connectTabuGameSocket(ticket: string): Promise<WebSocket> {
  let base = await getNetworkApiBaseUrl();
  if (Platform.OS === "web" && !base) base = window.location.origin;
  if (!base) throw new NetworkApiError("Sunucu adresi ayarlı değil.", 0, "API_NOT_CONFIGURED");
  const url = new URL(`${base}${NETWORK_PREFIX}/games/live`);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return new WebSocket(url.toString(), ["network-game", `ticket.${ticket}`]);
}

export async function getAdminSystemStatus() {
  return networkRequest<{ status: "ok"; version: string; database: "connected"; activeAccounts: number; posts: number; clubs: number; openReports: number; pendingFeedback: number; checkedAt: string }>("/admin/system-status");
}

export async function getClubEvents(clubId: number) {
  return networkRequest<{ events: NetworkClubEvent[] }>(`/clubs/${clubId}/events`);
}

export async function createClubEvent(clubId: number, input: { title: string; description: string; location: string; mediaId?: number; startsAt: string; endsAt?: string | null }) {
  return networkRequest<{ eventId: number }>(`/clubs/${clubId}/events`, { method: "POST", body: JSON.stringify(input) });
}

export async function rsvpClubEvent(eventId: number, status: "going" | "interested" | "none") {
  return networkRequest<{ status: "going" | "interested" | null }>(`/club-events/${eventId}/rsvp`, { method: "PUT", body: JSON.stringify({ status }) });
}

export async function deleteClubEvent(eventId: number) {
  return networkRequest<{ removed: boolean }>(`/club-events/${eventId}`, { method: "DELETE" });
}

export async function resendVerification(email: string) {
  return networkRequest<{ message: string }>("/email/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function verifyEmail(email: string, code: string) {
  return networkRequest<{ message: string }>("/email/verify", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });
}

export async function forgotPassword(email: string) {
  return networkRequest<{ message: string }>("/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, password: string) {
  return networkRequest<{ message: string }>("/password/reset", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export async function createInvite(days: number) {
  return networkRequest<{ inviteToken: string; expiresAt: string }>(
    "/admin/invites",
    { method: "POST", body: JSON.stringify({ days }) },
  );
}

export async function getInvites() {
  return networkRequest<{
    invites: Array<{ id: number; expiresAt: string; usedAt: string | null }>;
  }>("/admin/invites");
}

export async function getReports() {
  return networkRequest<{
    reports: Array<{
      id: number;
      reason: string;
      details: string | null;
      createdAt: string;
      resolvedAt: string | null;
      post?: NetworkPost | null;
    }>;
  }>("/admin/reports");
}

export async function resolveReport(id: number) {
  return networkRequest<{ message: string }>(`/admin/reports/${id}/resolve`, {
    method: "POST",
  });
}

export async function networkMediaUrl(id: number, still = false): Promise<string> {
  const base = await getNetworkApiBaseUrl();
  if (Platform.OS !== "web" && !base)
    throw new NetworkApiError(
      "Medya sunucusu henüz yayınlanmadı.",
      0,
      "API_NOT_CONFIGURED",
    );
  return `${base}${NETWORK_PREFIX}/media/${id}${still ? "?still=1" : ""}`;
}

export async function networkMediaHeaders(): Promise<Record<string, string>> {
  const token = await getNetworkToken();
  return {
    ...(Platform.OS !== "web" ? { "ngrok-skip-browser-warning": "true" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function fetchNetworkMedia(id: number, still = false): Promise<Blob> {
  const url = await networkMediaUrl(id, still);
  const response = await fetch(url, {
    credentials: "include",
    headers: await networkMediaHeaders(),
  });
  if (response.status === 401) await clearNetworkToken();
  if (!response.ok)
    throw new NetworkApiError("Bu medya alınamadı.", response.status);
  return response.blob();
}

export async function pickedAssetToBase64(
  asset: ImagePickerAsset,
  maxBytes = MAX_IMAGE_BYTES,
): Promise<{
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}> {
  if (asset.base64) return validatePickedBase64(asset.base64, maxBytes);
  const mimeType =
    asset.mimeType === "image/png" ||
    asset.mimeType === "image/webp" ||
    asset.mimeType === "image/gif"
      ? asset.mimeType
      : "image/jpeg";
  if (
    asset.mimeType &&
    !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(asset.mimeType)
  ) {
    throw new NetworkApiError(
      "Yalnızca JPEG, PNG, WebP veya GIF görseller kabul edilir.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  }
  if (asset.fileSize && asset.fileSize > maxBytes)
    throw new NetworkApiError(
      `Görsel ${Math.round(maxBytes / BYTES_PER_MB)} MB sınırını aşamaz.`,
      0,
      "MEDIA_TOO_LARGE",
    );
  const response = await fetch(asset.uri);
  if (!response.ok)
    throw new NetworkApiError("Görsel okunamadı.", response.status);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > maxBytes)
    throw new NetworkApiError(
      `Görsel ${Math.round(maxBytes / BYTES_PER_MB)} MB sınırını aşamaz.`,
      0,
      "MEDIA_TOO_LARGE",
    );
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk)
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  const base64 =
    typeof globalThis.btoa === "function"
      ? globalThis.btoa(binary)
      : (
          globalThis as {
            Buffer?: {
              from(
                value: string,
                encoding: string,
              ): { toString(encoding: string): string };
            };
          }
        ).Buffer?.from(binary, "binary").toString("base64");
  if (!base64)
    throw new NetworkApiError("Görsel kodlanamadı.", 0, "MEDIA_ENCODING");
  return { data: base64, mimeType };
}
