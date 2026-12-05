import "@/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { DeviceEventEmitter, Platform } from "react-native";
import "@/lib/_core/nativewind-pressable";
import { ThemeProvider } from "@/lib/theme-provider";
import { NetworkDesignProvider } from "@/lib/network-design";
import { NetworkThemeProvider } from "@/lib/network-theme";
import { GlobalBackButton } from "@/components/network/GlobalBackButton";
import { NetworkUpdatePrompt } from "@/components/network/NetworkUpdatePrompt";
import { NetworkEffectsHost } from "@/components/network/NetworkEffectsHost";
import { NavigationShell } from "@/components/network/NavigationShell";
import { NetworkAuthProvider } from "@/lib/network-auth";
import { useNetworkAuth } from "@/lib/network-auth";
import { requestNotificationPermissionOnce, syncGrantedPushNotifications } from "@/lib/network-push";
import * as Notifications from "expo-notifications";
import { playNetworkEffect, stopNetworkEffect } from "@/lib/network-effects";
import { useRouter } from "expo-router";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import type { EdgeInsets, Metrics, Rect } from "react-native-safe-area-context";

import { trpc, createTRPCClient } from "@/lib/trpc";
import {
  initManusRuntime,
  subscribeSafeAreaInsets,
} from "@/lib/_core/manus-runtime";

const DEFAULT_WEB_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_WEB_FRAME: Rect = { x: 0, y: 0, width: 0, height: 0 };

function PushRegistrationSync() {
  const router = useRouter();
  const { authState } = useNetworkAuth();
  useEffect(() => {
    if (authState === "authenticated") {
      void requestNotificationPermissionOnce()
        .catch(() => undefined)
        .finally(() => void syncGrantedPushNotifications().catch(() => undefined));
    }
  }, [authState]);
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data ?? {};
      playNetworkEffect(data.kind === "call" ? "call" : "notification");
    });
    const response = Notifications.addNotificationResponseReceivedListener((event) => {
      const data = event.notification.request.content.data ?? {};
      if (typeof data.entityId === "number" && data.kind === "call") {
        stopNetworkEffect("call");
        router.push(`/messages/${data.entityId}` as never);
      } else if (typeof data.entityId === "number" && data.kind === "message")
        router.push(`/messages/${data.entityId}` as never);
      else if (data.kind === "update") {
        router.push("/(tabs)" as never);
        DeviceEventEmitter.emit("network.update.check");
      }
      else if (data.kind === "like" || data.kind === "comment")
        router.push("/(tabs)" as never);
    });
    return () => {
      received.remove();
      response.remove();
    };
  }, [router]);
  return null;
}

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const initialInsets = initialWindowMetrics?.insets ?? DEFAULT_WEB_INSETS;
  const initialFrame = initialWindowMetrics?.frame ?? DEFAULT_WEB_FRAME;

  const [insets, setInsets] = useState<EdgeInsets>(initialInsets);
  const [frame, setFrame] = useState<Rect>(initialFrame);

  // Initialize Manus runtime for cookie injection from parent container
  useEffect(() => {
    initManusRuntime();
  }, []);

  const handleSafeAreaUpdate = useCallback((metrics: Metrics) => {
    setInsets(metrics.insets);
    setFrame(metrics.frame);
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const unsubscribe = subscribeSafeAreaInsets(handleSafeAreaUpdate);
    return () => unsubscribe();
  }, [handleSafeAreaUpdate]);

  // Create clients once and reuse them
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Disable automatic refetching on window focus for mobile
            refetchOnWindowFocus: false,
            // Retry failed requests once
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() => createTRPCClient());

  // Ensure minimum 8px padding for top and bottom on mobile
  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? {
      insets: initialInsets,
      frame: initialFrame,
    };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top: Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, [initialInsets, initialFrame]);

  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <trpc.Provider client={trpcClient} queryClient={queryClient}>
        <QueryClientProvider client={queryClient}>
          {/* Default to hiding native headers so raw route segments don't appear (e.g. "(tabs)", "products/[id]"). */}
          {/* If a screen needs the native header, explicitly enable it and set a human title via Stack.Screen options. */}
          {/* in order for ios apps tab switching to work properly, use presentation: "fullScreenModal" for login page, whenever you decide to use presentation: "modal*/}
          <NetworkAuthProvider>
            <PushRegistrationSync />
            <NetworkDesignProvider>
              <NetworkThemeProvider>
                <NavigationShell>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="premium" />
                    <Stack.Screen name="auth" />
                    <Stack.Screen name="oauth/callback" />
                  </Stack>
                </NavigationShell>
                <GlobalBackButton />
                <NetworkUpdatePrompt />
                <NetworkEffectsHost />
                <StatusBar style="auto" />
              </NetworkThemeProvider>
            </NetworkDesignProvider>
          </NetworkAuthProvider>
        </QueryClientProvider>
      </trpc.Provider>
    </GestureHandlerRootView>
  );

  const shouldOverrideSafeArea = Platform.OS === "web";

  if (shouldOverrideSafeArea) {
    return (
      <ThemeProvider>
        <SafeAreaProvider initialMetrics={providerInitialMetrics}>
          <SafeAreaFrameContext.Provider value={frame}>
            <SafeAreaInsetsContext.Provider value={insets}>
              {content}
            </SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
        </SafeAreaProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={providerInitialMetrics}>
        {content}
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
