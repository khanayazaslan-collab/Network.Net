import { MaterialIcons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar } from "./NetworkUI";
import type { NetworkUser } from "@shared/network";

export type NavigationItem = {
  path: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  section: string;
  motion?: "gear" | "profile";
};

export const NAVIGATION_SECTIONS: { title: string; items: NavigationItem[] }[] = [
  {
    title: "NETWORK",
    items: [
      { path: "/", label: "Ana sayfa", icon: "home", section: "NETWORK" },
      { path: "/discover", label: "Keşfet", icon: "search", section: "NETWORK" },
      { path: "/compose", label: "Paylaş", icon: "edit", section: "NETWORK" },
      { path: "/rooms", label: "Odalar", icon: "forum", section: "NETWORK" },
      { path: "/stream", label: "Stream", icon: "sensors", section: "NETWORK" },
      { path: "/clubs", label: "Kulüpler", icon: "groups", section: "NETWORK" },
      { path: "/shared-feeds", label: "Kesişim akışları", icon: "people-alt", section: "NETWORK" },
      { path: "/messages", label: "Mesajlar", icon: "mail-outline", section: "NETWORK" },
      { path: "/notifications", label: "Bildirimler", icon: "notifications-none", section: "NETWORK" },
    ],
  },
  {
    title: "KEŞFET",
    items: [
      { path: "/games", label: "Oyunlar · Yılan", icon: "sports-esports", section: "KEŞFET" },
      { path: "/premium", label: "Premium", icon: "workspace-premium", section: "KEŞFET" },
    ],
  },
  {
    title: "HESAP",
    items: [
      { path: "/profile", label: "Profilim", icon: "person-outline", section: "HESAP", motion: "profile" },
      { path: "/profile/settings", label: "Ayarlar", icon: "settings", section: "HESAP", motion: "gear" },
    ],
  },
];

export function getNavigationSections(user: NetworkUser | null | undefined) {
  const canModerateAccounts = Boolean(user && (user.role === "owner" || user.role === "admin" || user.permissions?.includes("accounts.moderate")));
  if (!canModerateAccounts) return NAVIGATION_SECTIONS;
  return [...NAVIGATION_SECTIONS, { title: "YÖNETİM", items: [{ path: "/admin/accounts", label: "Hesap yönetimi", icon: "manage-accounts" as const, section: "YÖNETİM" }] }];
}

export function isNavigationPathActive(pathname: string, path: string): boolean {
  if (path === "/") return pathname === "/" || pathname === "/(tabs)";
  if (path === "/profile") return pathname === "/profile" || (pathname.startsWith("/profile/") && pathname !== "/profile/settings");
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function AnimatedNavLink({
  item,
  active,
  compact = false,
  onPress,
}: {
  item: NavigationItem;
  active: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  const { colors, fontFamily, scheme } = useNetworkTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const iconMotion = useRef(new Animated.Value(0)).current;
  const [hovered, setHovered] = useState(false);
  const pressIn = (_event: GestureResponderEvent) => {
    Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 24, bounciness: 5 }).start();
    if (item.motion === "gear") {
      iconMotion.setValue(0);
      Animated.timing(iconMotion, { toValue: 1, duration: 300, useNativeDriver: true }).start(() => iconMotion.setValue(0));
    } else if (item.motion === "profile") {
      iconMotion.setValue(0);
      Animated.sequence([
        Animated.timing(iconMotion, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.timing(iconMotion, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]).start();
    } else {
      iconMotion.setValue(0);
      Animated.sequence([
        Animated.timing(iconMotion, { toValue: 1, duration: 100, useNativeDriver: true }),
        Animated.timing(iconMotion, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start();
    }
  };
  const pressOut = (_event: GestureResponderEvent) => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 5 }).start();
  };
  const rotate = iconMotion.interpolate({
    inputRange: [0, 1],
    outputRange: item.motion === "gear" ? ["0deg", "180deg"] : item.motion === "profile" ? ["0deg", "-10deg"] : ["0deg", "-8deg"],
  });
  const lift = iconMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{ marginBottom: compact ? 5 : 3 }}
    >
      <Animated.View
        style={{
          minHeight: compact ? 48 : 43,
          paddingHorizontal: compact ? 14 : 13,
          borderRadius: 24,
          flexDirection: "row",
          alignItems: "center",
          gap: 13,
          backgroundColor: active ? colors.accentSoft : hovered ? colors.elevated : "transparent",
          shadowColor: active ? colors.accent : "transparent",
          shadowOpacity: active ? (scheme === "dark" ? 0.16 : 0.1) : 0,
          shadowRadius: active ? 12 : 0,
          shadowOffset: { width: 0, height: 3 },
          elevation: active ? 2 : 0,
          transform: [{ scale }],
        }}
      >
        <Animated.View style={{ transform: [{ rotate }, { translateY: lift }] }}>
          <MaterialIcons name={item.icon} size={compact ? 22 : 21} color={active ? colors.accent : colors.text} />
        </Animated.View>
        {!compact ? (
          <Text numberOfLines={1} style={{ color: active ? colors.accent : colors.text, fontFamily, fontSize: 15, fontWeight: active ? "800" : "600", flex: 1 }}>
            {item.label}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

export function useMobileNavigationDrawer() {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  visibleRef.current = visible;
  const open = useCallback(() => setVisible(true), []);
  const close = useCallback(() => setVisible(false), []);
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event: GestureResponderEvent, gesture: PanResponderGestureState) => {
      const horizontal = Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25;
      return horizontal && (visibleRef.current ? gesture.dx < -35 : gesture.x0 < 24 && gesture.dx > 42);
    },
    onPanResponderRelease: (_event: GestureResponderEvent, gesture: PanResponderGestureState) => {
      if (visibleRef.current && gesture.dx < -55) setVisible(false);
      else if (!visibleRef.current && gesture.x0 < 24 && gesture.dx > 55) setVisible(true);
    },
  }), []);
  return { visible, open, close, panHandlers: panResponder.panHandlers };
}

export function MobileNavigationDrawer({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, fontFamily } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const panelWidth = Math.min(326, Math.round(width * 0.84));
  useEffect(() => {
    Animated.timing(slide, { toValue: visible ? 1 : 0, duration: visible ? 230 : 190, useNativeDriver: true }).start();
  }, [slide, visible]);
  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });
  const choose = (path: string) => {
    onClose();
    router.navigate(path as never);
  };
  return (
    <View pointerEvents={visible ? "auto" : "none"} style={{ ...StyleSheetAbsolute, zIndex: 1000, elevation: 100 }}>
      <Animated.View style={{ ...StyleSheetAbsolute, opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 0.48] }), backgroundColor: "#000" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" onPress={onClose} style={StyleSheetAbsolute} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal={visible} style={{ ...StyleSheetAbsolute, width: panelWidth, backgroundColor: colors.background, borderRightWidth: 1, borderRightColor: colors.border, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 14, transform: [{ translateX }] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 5, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-7deg" }] }}>
            <MaterialIcons name="hub" size={21} color="#fff" />
          </View>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900", letterSpacing: 1.5, fontFamily, flex: 1 }}>NETWORK</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" onPress={onClose} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
            <MaterialIcons name="close" size={21} color={colors.muted} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 10 }} showsVerticalScrollIndicator={false}>
          {getNavigationSections(user).filter((section) => section.title !== "HESAP").map((section) => (
            <View key={section.title} style={{ marginBottom: 10 }}>
              <Text style={{ color: colors.muted, fontFamily, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, paddingHorizontal: 13, marginBottom: 4 }}>{section.title}</Text>
              {section.items.map((item) => (
                <AnimatedNavLink key={item.path} item={item} active={isNavigationPathActive(pathname, item.path)} onPress={() => choose(item.path)} />
              ))}
            </View>
          ))}
        </ScrollView>
        <View style={{ flex: 1 }} />
        {user ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Profilim" onPress={() => choose("/profile")} style={{ minHeight: 54, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.surface }}>
              <NetworkAvatar name={user.displayName} mediaId={user.avatarId} size={38} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontFamily, fontWeight: "800" }}>{user.displayName}</Text>
                <Text style={{ color: colors.muted, fontFamily, fontSize: 12 }}>Profilim</Text>
              </View>
              <MaterialIcons name="person-outline" size={22} color={colors.accent} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ayarlar" onPress={() => choose("/profile/settings")} style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surface }}>
              <MaterialIcons name="settings" size={22} color={colors.accent} />
              <Text style={{ color: colors.text, fontFamily, fontWeight: "800", flex: 1 }}>Ayarlar</Text>
              <MaterialIcons name="chevron-right" size={22} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const StyleSheetAbsolute = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};
