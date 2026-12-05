import * as Updates from "expo-updates";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, DeviceEventEmitter, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkTheme } from "@/lib/network-theme";

type UpdateState = "idle" | "downloading" | "restarting" | "failed";

export function NetworkUpdatePrompt() {
  const { colors, fontFamily } = useNetworkTheme();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<UpdateState>("idle");
  const checking = useRef(false);
  const applying = useRef(false);

  const checkAndApply = useCallback(async () => {
    if (Platform.OS === "web" || !Updates.isEnabled || checking.current || applying.current)
      return;
    checking.current = true;
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        setState("idle");
        return;
      }
      setState("downloading");
      const downloaded = await Updates.fetchUpdateAsync();
      if (!downloaded.isNew) {
        setState("idle");
        return;
      }
      applying.current = true;
      setState("restarting");
      // Let the status banner render before the app reloads into the new bundle.
      await new Promise((resolve) => setTimeout(resolve, 450));
      await Updates.reloadAsync();
    } catch {
      applying.current = false;
      setState("failed");
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" || !Updates.isEnabled) return;
    void checkAndApply();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void checkAndApply();
    });
    const pushSubscription = DeviceEventEmitter.addListener("network.update.check", () => void checkAndApply());
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void checkAndApply();
    }, 15 * 60 * 1000);
    return () => {
      subscription.remove();
      pushSubscription.remove();
      clearInterval(timer);
    };
  }, [checkAndApply]);

  if (Platform.OS === "web" || !Updates.isEnabled || state === "idle") return null;
  const label = state === "downloading"
    ? "Yeni güncelleme indiriliyor…"
    : state === "restarting"
      ? "NETWORK güncelleniyor…"
      : "Güncelleme indirilemedi";

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        position: "absolute",
        top: insets.top + 8,
        left: 12,
        right: 12,
        zIndex: 10_000,
        elevation: 20,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 12,
      }}
    >
      <Text style={{ color: colors.text, fontFamily, fontSize: 15, fontWeight: "800" }}>
        {label}
      </Text>
      {state === "failed" ? (
        <>
          <Text style={{ color: colors.muted, fontFamily, marginTop: 5 }}>
            İnternet bağlantısı geldiğinde otomatik olarak yeniden denenecek.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void checkAndApply()}
            style={{ minHeight: 44, marginTop: 8, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: colors.accent, fontFamily, fontWeight: "800" }}>
              Şimdi tekrar dene
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
