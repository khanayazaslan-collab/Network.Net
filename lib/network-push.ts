import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerPushToken, removePushToken } from "./network-api";

const TOKEN_KEY = "network.push-token";
const SOUND_KEY = "network.notification-sound";
const FIRST_PERMISSION_PROMPT_KEY = "network.notification-permission-prompted";
const PREFERENCES_KEY = "network.notification-preferences";
export const NETWORK_NOTIFICATION_KINDS = ["message", "like", "comment", "follow", "call", "update", "event"] as const;
export type NetworkNotificationPreferences = { enabled: Record<string, boolean>; sounds: Record<string, boolean>; quietStart: string | null; quietEnd: string | null };

const DEFAULT_PREFERENCES: NetworkNotificationPreferences = {
  enabled: Object.fromEntries(NETWORK_NOTIFICATION_KINDS.map((kind) => [kind, true])),
  sounds: Object.fromEntries(NETWORK_NOTIFICATION_KINDS.map((kind) => [kind, kind !== "call"])),
  quietStart: null,
  quietEnd: null,
};

export async function getNotificationPreferences(): Promise<NetworkNotificationPreferences> {
  try {
    const raw = await AsyncStorage.getItem(PREFERENCES_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const value = JSON.parse(raw) as Partial<NetworkNotificationPreferences>;
    return {
      enabled: { ...DEFAULT_PREFERENCES.enabled, ...(value.enabled ?? {}) },
      sounds: { ...DEFAULT_PREFERENCES.sounds, ...(value.sounds ?? {}) },
      quietStart: value.quietStart ?? null,
      quietEnd: value.quietEnd ?? null,
    };
  } catch { return DEFAULT_PREFERENCES; }
}

export async function setNotificationPreferences(patch: Partial<NetworkNotificationPreferences>): Promise<void> {
  const next = { ...(await getNotificationPreferences()), ...patch };
  await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(next));
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token && (Platform.OS === "android" || Platform.OS === "ios"))
    await registerPushToken(token, Platform.OS, await getPushSoundEnabled(), next);
}

async function configureNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "NETWORK bildirimleri",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
  await Notifications.setNotificationChannelAsync("network-calls", {
    name: "Gelen aramalar",
    importance: Notifications.AndroidImportance.MAX,
    sound: "incoming_call.wav",
    vibrationPattern: [0, 350, 180, 350, 180, 700],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

export async function requestNotificationPermissionOnce(): Promise<void> {
  if (Platform.OS === "web") return;
  if (await AsyncStorage.getItem(FIRST_PERMISSION_PROMPT_KEY)) return;
  await AsyncStorage.setItem(FIRST_PERMISSION_PROMPT_KEY, "true");
  await enablePushNotifications();
}

export async function getPushSoundEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(SOUND_KEY)) !== "false";
}

export async function setPushSoundEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(SOUND_KEY, enabled ? "true" : "false");
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token && (Platform.OS === "android" || Platform.OS === "ios"))
    await registerPushToken(token, Platform.OS, enabled, await getNotificationPreferences());
}

async function obtainToken(): Promise<string> {
  if (Platform.OS !== "ios" && Platform.OS !== "android")
    throw new Error("push_mobile_only");
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error("push_project_not_configured");
  const result = await Notifications.getExpoPushTokenAsync({ projectId });
  return result.data;
}

export async function enablePushNotifications(): Promise<void> {
  if (Platform.OS === "web") throw new Error("push_mobile_only");
  await configureNotificationChannels();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error("push_permission_denied");
  const token = await obtainToken();
  const soundEnabled = await getPushSoundEnabled();
  await registerPushToken(token, Platform.OS as "ios" | "android", soundEnabled, await getNotificationPreferences());
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function syncGrantedPushNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  await configureNotificationChannels();
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  const token = await obtainToken();
  await registerPushToken(token, Platform.OS as "ios" | "android", await getPushSoundEnabled(), await getNotificationPreferences());
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function unregisterPushNotifications(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  try {
    if (token) await removePushToken(token);
  } finally {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const kind = String(notification.request.content.data?.kind ?? "");
    const preferences = await getNotificationPreferences();
    const quiet = (() => {
      if (!preferences.quietStart || !preferences.quietEnd) return false;
      const [sh, sm] = preferences.quietStart.split(":").map(Number);
      const [eh, em] = preferences.quietEnd.split(":").map(Number);
      const now = new Date(); const current = now.getHours() * 60 + now.getMinutes(); const start = sh * 60 + sm; const end = eh * 60 + em;
      return start === end ? false : start < end ? current >= start && current < end : current >= start || current < end;
    })();
    const enabled = preferences.enabled[kind] !== false && !quiet;
    return {
      shouldShowBanner: enabled,
      shouldShowList: enabled,
      shouldPlaySound: enabled && kind !== "call" && preferences.sounds[kind] !== false && await getPushSoundEnabled(),
      shouldSetBadge: false,
    };
  },
});
