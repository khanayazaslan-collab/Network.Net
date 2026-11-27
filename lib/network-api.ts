import Constants from "expo-constants";
import { Platform } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";
import type {
  NetworkConversation,
  NetworkMessage,
  NetworkPost,
  NetworkStatus,
  NetworkUser,
  Visibility,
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
export {
  apiErrorMessage,
  NetworkApiError,
  normalizeApiBaseUrl,
  parseNetworkToken,
} from "./network-helpers";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const NETWORK_PREFIX = "/api/network";

type RequestOptions = RequestInit & { skipAuthCleanup?: boolean };

function runtimeApiBase(): string {
  if (Platform.OS === "web") return "";
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const configured =
    extra.apiBaseUrl ?? process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
  return typeof configured === "string" ? configured : "";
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
      return normalizeApiBaseUrl(custom, Platform.OS !== "web");
    } catch {
      // An invalid saved value must not prevent checking the runtime fallback.
    }
  }
  const runtime = runtimeApiBase();
  if (runtime) {
    try {
      const allowDevRuntime =
        Platform.OS !== "web" && typeof __DEV__ !== "undefined" && __DEV__;
      return normalizeApiBaseUrl(
        runtime,
        Platform.OS !== "web" && !allowDevRuntime,
      );
    } catch {
      // A preview/localhost value must not silently become a native endpoint.
      if (Platform.OS !== "web") return "";
    }
  }
  // Web Preview may use the same origin and therefore a relative /api/network path.
  return Platform.OS === "web" ? "" : "";
}

export async function saveCustomApiBaseUrl(value: string): Promise<string> {
  const normalized = normalizeApiBaseUrl(value, true);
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
  if (
    !headers.has("Content-Type") &&
    options.body &&
    typeof options.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }
  const token = await getNetworkToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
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
  return networkRequest<{ token: string; user: NetworkUser }>("/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function register(input: {
  inviteToken: string;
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

export async function feed() {
  return networkRequest<{ posts: NetworkPost[] }>("/feed");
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
) {
  return networkRequest<{ post: NetworkPost }>("/posts", {
    method: "POST",
    body: JSON.stringify({ body, visibility, mediaId }),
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

export async function resendVerification(email: string) {
  return networkRequest<{ message: string }>("/email/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function verifyEmail(token: string) {
  return networkRequest<{ message: string }>("/email/verify", {
    method: "POST",
    body: JSON.stringify({ token }),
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
  return token ? { Authorization: `Bearer ${token}` } : {};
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
      "Yalnızca JPEG, PNG veya WebP görseller kabul edilir.",
      0,
      "UNSUPPORTED_MEDIA",
    );
  }
  if (asset.fileSize && asset.fileSize > maxBytes)
    throw new NetworkApiError(
      `Görsel ${Math.round(maxBytes / 1048576)} MiB sınırını aşamaz.`,
      0,
      "MEDIA_TOO_LARGE",
    );
  const response = await fetch(asset.uri);
  if (!response.ok)
    throw new NetworkApiError("Görsel okunamadı.", response.status);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > maxBytes)
    throw new NetworkApiError(
      `Görsel ${Math.round(maxBytes / 1048576)} MiB sınırını aşamaz.`,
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
