import { MaterialIcons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import type { ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar } from "./NetworkUI";
import { AnimatedNavLink, getNavigationSections, isNavigationPathActive } from "./AppNavigation";

export const SHELL_MIN_WIDTH = 760;

export function useWebShell(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= SHELL_MIN_WIDTH;
}

function Brand({ compact }: { compact: boolean }) {
  const { colors } = useNetworkTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 12,
        marginBottom: 18,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 13,
          backgroundColor: colors.accent,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ rotate: "-8deg" }],
        }}
      >
        <MaterialIcons name="hub" size={24} color="#fff" />
      </View>
      {compact ? null : (
        <Text
          style={{
            color: colors.text,
            fontSize: 21,
            fontWeight: "900",
            letterSpacing: 2.2,
          }}
        >
          NETWORK
        </Text>
      )}
    </View>
  );
}

function LeftRail({ compact }: { compact: boolean }) {
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <View
      style={{
      width: compact ? 76 : 244,
      paddingVertical: 14,
      paddingHorizontal: compact ? 8 : 12,
        borderRightWidth: 1,
        borderRightColor: colors.border,
        alignItems: compact ? "center" : "stretch",
      }}
    >
      <Brand compact={compact} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        {getNavigationSections(user).map((section) => (
          <View key={section.title} style={{ marginBottom: 10 }}>
            {!compact ? <Text style={{ color: colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1.1, paddingHorizontal: 13, marginBottom: 3 }}>{section.title}</Text> : null}
            {section.items.map((item) => (
              <AnimatedNavLink
                key={item.path}
                item={item}
                compact={compact}
                active={isNavigationPathActive(pathname, item.path)}
                onPress={() => router.navigate(item.path as never)}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Paylaş"
        onPress={() => router.navigate("/compose" as never)}
        style={{
          marginTop: 14,
          minHeight: 46,
          borderRadius: 26,
          backgroundColor: colors.accent,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 8,
          width: compact ? 52 : "auto",
          alignSelf: compact ? "center" : "stretch",
        }}
      >
        <MaterialIcons name="edit" size={22} color="#fff" />
        {compact ? null : (
          <Text style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}>
            Paylaş
          </Text>
        )}
      </Pressable>
      {user ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profilini aç"
          onPress={() => router.navigate("/profile" as never)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 10,
            borderRadius: 30,
          }}
        >
          <NetworkAvatar
            name={user.displayName}
            mediaId={user.avatarId}
            size={42}
          />
          {compact ? null : (
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{ color: colors.text, fontWeight: "800" }}
              >
                {user.displayName}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>
                {user.username ? `@${user.username}` : ""}
              </Text>
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Desktop web shell: the left menu selects the single active content view.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { colors } = useNetworkTheme();
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        justifyContent: "center",
        backgroundColor: colors.background,
      }}
    >
      <LeftRail compact={false} />
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 1680,
          borderRightWidth: 1,
          borderRightColor: colors.border,
        }}
      >
        {children}
      </View>
    </View>
  );
}
