import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { listRooms, type RoomSummary } from "@/lib/network-rooms";
import { useNetworkTheme } from "@/lib/network-theme";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { NetworkAvatar } from "./NetworkUI";

export const SHELL_MIN_WIDTH = 760;

type NavItem = {
  path: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
};
const NAV: NavItem[] = [
  { path: "/", label: "Akış", icon: "home" },
  { path: "/discover", label: "Keşfet", icon: "search" },
  { path: "/rooms", label: "Odalar", icon: "forum" },
  { path: "/messages", label: "Mesajlar", icon: "mail-outline" },
  { path: "/profile", label: "Profil", icon: "person-outline" },
];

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
  const { colors, fontFamily } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <View
      style={{
        width: compact ? 76 : 270,
        paddingVertical: 18,
        paddingHorizontal: compact ? 8 : 14,
        borderRightWidth: 1,
        borderRightColor: colors.border,
        alignItems: compact ? "center" : "stretch",
      }}
    >
      <Brand compact={compact} />
      {NAV.map((item) => {
        const active = pathname === item.path;
        return (
          <Pressable
            key={item.path}
            accessibilityRole="link"
            accessibilityLabel={item.label}
            onPress={() => router.navigate(item.path as never)}
            style={(state) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 16,
              minHeight: 52,
              paddingHorizontal: compact ? 14 : 16,
              borderRadius: 26,
              marginBottom: 4,
              backgroundColor: active
                ? colors.accentSoft
                : (state as { hovered?: boolean }).hovered
                  ? colors.elevated
                  : "transparent",
            })}
          >
            <MaterialIcons
              name={item.icon}
              size={26}
              color={active ? colors.accent : colors.text}
            />
            {compact ? null : (
              <Text
                style={{
                  color: active ? colors.accent : colors.text,
                  fontSize: 18,
                  fontWeight: active ? "800" : "600",
                  fontFamily,
                }}
              >
                {item.label}
              </Text>
            )}
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Paylaş"
        onPress={() => router.navigate("/compose" as never)}
        style={{
          marginTop: 14,
          minHeight: 52,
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
      <View style={{ flex: 1 }} />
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

function RightRail() {
  const { colors } = useNetworkTheme();
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [creating, setCreating] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = () =>
        listRooms()
          .then((result) => active && setRooms(result.rooms))
          .catch(() => undefined);
      void load();
      const timer = setInterval(load, 8000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, []),
  );
  const card = {
    backgroundColor: colors.elevated,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  } as const;
  return (
    <ScrollView
      style={{ width: 330 }}
      contentContainerStyle={{ padding: 18 }}
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        accessibilityRole="search"
        onPress={() => router.navigate("/discover" as never)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 46,
          paddingHorizontal: 16,
          borderRadius: 23,
          backgroundColor: colors.elevated,
          marginBottom: 16,
        }}
      >
        <MaterialIcons name="search" size={22} color={colors.muted} />
        <Text style={{ color: colors.muted, fontSize: 15 }}>
          Üye ara
        </Text>
      </Pressable>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          padding: 10,
          paddingLeft: 14,
          borderRadius: 16,
          backgroundColor: colors.elevated,
          marginBottom: 16,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Odaları büyüt"
          onPress={() => router.navigate("/rooms" as never)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}
        >
          <MaterialIcons name="forum" size={22} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
              Odalar
            </Text>
            <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12 }}>
              {rooms.length === 0
                ? "Şu an açık oda yok"
                : `${rooms.length} açık · ${rooms
                    .slice(0, 2)
                    .map((room) => room.name)
                    .join(", ")}`}
            </Text>
          </View>
          {rooms.length > 0 ? (
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: colors.success,
              }}
            />
          ) : null}
          <MaterialIcons name="open-in-full" size={18} color={colors.muted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Oda kur"
          onPress={() => setCreating(true)}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.accent,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="add" size={22} color="#fff" />
        </Pressable>
      </View>
      <CreateRoomDialog
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(room) => {
          setCreating(false);
          router.push(`/room/${room.id}` as never);
        }}
      />
      <View style={card}>
        <Text
          style={{
            color: colors.text,
            fontSize: 19,
            fontWeight: "900",
            marginBottom: 6,
          }}
        >
          NETWORK
        </Text>
        <Text style={{ color: colors.muted, lineHeight: 20, fontSize: 13 }}>
          Davetli üyelerin sakin alanı. Reklam, sahte kullanıcı ya da örnek
          akış yok.
        </Text>
      </View>
    </ScrollView>
  );
}

/**
 * Geniş web ekranı: sol gezinti, orta akış, sağ yan panel (X/Facebook düzeni).
 * /rooms sayfası tam genişlik kullanır (oda düzeni kendi panellerini çizer).
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { colors } = useNetworkTheme();
  const full = width >= 1180;
  const wideMain = pathname === "/rooms";
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        justifyContent: "center",
        backgroundColor: colors.background,
      }}
    >
      <LeftRail compact={!full || wideMain} />
      <View
        style={{
          flex: wideMain ? 1 : undefined,
          width: wideMain ? undefined : 640,
          maxWidth: "100%",
          borderRightWidth: wideMain ? 0 : 1,
          borderRightColor: colors.border,
        }}
      >
        {children}
      </View>
      {full && !wideMain ? <RightRail /> : null}
    </View>
  );
}
