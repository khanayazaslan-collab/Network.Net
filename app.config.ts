// Load environment variables with proper priority (system > .env)
import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";

// Bundle ID format: space.manus.<project_name_dots>.<timestamp>
// e.g., "my-app" created at 2024-01-15 10:30:45 -> "space.manus.my.app.t20240115103045"
// Bundle ID can only contain letters, numbers, and dots
// Android requires each dot-separated segment to start with a letter
const isLanVariant = process.env.EXPO_PUBLIC_ALLOW_LAN_HTTP === "true";
const rawBundleId = isLanVariant
  ? "space.manus.networkapp.lan.t277631012045689"
  : "space.manus.networkapp.t277631012045689";
const bundleId =
  rawBundleId
    .replace(/[-_]/g, ".") // Replace hyphens/underscores with dots
    .replace(/[^a-zA-Z0-9.]/g, "") // Remove invalid chars
    .replace(/\.+/g, ".") // Collapse consecutive dots
    .replace(/^\.+|\.+$/g, "") // Trim leading/trailing dots
    .toLowerCase()
    .split(".")
    .map((segment) => {
      // Android requires each segment to start with a letter
      // Prefix with 'x' if segment starts with a digit
      return /^[a-zA-Z]/.test(segment) ? segment : "x" + segment;
    })
    .join(".") || "space.manus.app";
// Extract timestamp from bundle ID and prefix with "manus" for deep link scheme
// e.g., "space.manus.my.app.t20240115103045" -> "manus20240115103045"
const timestamp = bundleId.split(".").pop()?.replace(/^t/, "") ?? "";
const schemeFromBundleId = `manus${timestamp}${isLanVariant ? "lan" : ""}`;
const easProjectId = "6223c301-1a65-4945-92ae-bb0161c123bd";

const env = {
  // App branding - update these values directly (do not use env vars)
  appName: isLanVariant ? "NETWORK Mobil LAN" : "NETWORK Mobil",
  appSlug: "networkapp",
  // S3 URL of the app logo - set this to the URL returned by generate_image when creating custom logo
  // Leave empty to use the default icon from assets/images/icon.png
  logoUrl:
    "https://files.manuscdn.com/user_upload_by_module/session_file/310519663895562461/ycnLyfdJxfcZrdRb.png",
  scheme: schemeFromBundleId,
  iosBundleId: bundleId,
  androidPackage: bundleId,
};

// Expo serializes this browser-safe subset into native and web bundles. The server-only
// MANUS_API_KEY and MANUS_JWT_SECRET must never enter this object.
const publicRuntime = {
  oauthPortalUrl:
    process.env.MANUS_OAUTH_PORTAL_URL ??
    process.env.VITE_OAUTH_PORTAL_URL ??
    process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL ??
    "",
  oauthServerUrl:
    process.env.MANUS_OAUTH_API_URL ??
    process.env.OAUTH_SERVER_URL ??
    process.env.EXPO_PUBLIC_OAUTH_SERVER_URL ??
    "",
  appId:
    process.env.MANUS_PROJECT_ID ??
    process.env.VITE_APP_ID ??
    process.env.EXPO_PUBLIC_APP_ID ??
    "",
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    (process.env.NODE_ENV === "development"
      ? ""
      : process.env.NETWORK_PUBLIC_URL?.trim().replace(/\/+$/, "") ||
        "https://networkapp-mxwz3qgp.manus.space"),
  allowLanHttp: process.env.EXPO_PUBLIC_ALLOW_LAN_HTTP === "true",
  turnstileSiteKey: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "",
};

function isPrivateLanHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:") return false;
    const octets = url.hostname.split(".").map(Number);
    if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255))
      return false;
    const [first, second] = octets;
    return (
      first === 10 ||
      (first === 192 && second === 168) ||
      (first === 172 && second >= 16 && second <= 31)
    );
  } catch {
    return false;
  }
}

const config: ExpoConfig = {
  name: env.appName,
  slug: env.appSlug,
  version: "1.1.2",
  // Keep the native runtime stable so existing compatible installs can receive this JavaScript update over OTA.
  runtimeVersion: "1.0.8",
  updates: {
    url: `https://u.expo.dev/${easProjectId}`,
    // NetworkUpdatePrompt performs foreground/launch checks and applies OTA bundles automatically.
    checkAutomatically: "NEVER",
    fallbackToCacheTimeout: 0,
  },
  extra: {
    ...publicRuntime,
    eas: { projectId: easProjectId },
  },
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: env.scheme,
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: env.iosBundleId,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: "Birebir görüntülü arama ve görüntülü odalar için kamera erişimi gerekir.",
      NSMicrophoneUsageDescription: "Sesli arama, görüntülü arama ve sesli odalar için mikrofon erişimi gerekir.",
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#FFFFFF",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
    },
    predictiveBackGestureEnabled: false,
    package: env.androidPackage,
    googleServicesFile: "./google-services.json",
    versionCode: 7,
    // HTTP is enabled only for a LAN build pointed at a private IPv4 address.
    permissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.CAMERA",
      "android.permission.POST_NOTIFICATIONS",
    ],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          {
            scheme: env.scheme,
            host: "*",
          },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-asset",
    "expo-updates",
    "expo-router",
    ["expo-notifications", { sounds: ["./assets/sounds/incoming_call.wav"] }],
    [
      "@config-plugins/react-native-webrtc",
      {
        cameraPermission: "Birebir görüntülü arama ve görüntülü odalar için kamera izni gerekir.",
        microphonePermission: "Sesli ve görüntülü görüşmeler için mikrofon izni gerekir.",
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "Paylaşım, profil ve kapak fotoğrafı seçmek için fotoğraflarınıza erişim izni gerekir.",
        cameraPermission:
          "Gönderi veya profil fotoğrafı çekerken kamera izni gerekir.",
        microphonePermission:
          "Kamera ile video kaydederken mikrofon izni gerekir.",
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#FFFFFF",
        dark: {
          backgroundColor: "#141821",
        },
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a", "x86_64"],
          minSdkVersion: 24,
          usesCleartextTraffic:
            publicRuntime.allowLanHttp &&
            isPrivateLanHttpUrl(publicRuntime.apiBaseUrl),
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
