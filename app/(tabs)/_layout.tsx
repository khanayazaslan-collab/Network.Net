import { MaterialIcons } from "@expo/vector-icons";
import { Redirect, Tabs, usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  Text,
  View,
  type ColorValue,
} from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkDesign } from "@/lib/network-design";
import { useNetworkTheme } from "@/lib/network-theme";
import { useWebShell } from "@/components/network/WebShell";

const TAB_LABELS: Record<string, string> = {
  "/": "Akış",
  "/discover": "Keşfet",
  "/compose": "Paylaş",
  "/rooms": "Odalar",
  "/stream": "Stream",
  "/messages": "Mesajlar",
  "/profile": "Profil",
};

/**
 * Web: sağ üstte "önceki sekmeye dön" düğmesi. Bir sekmeye girip işini bitiren kişi
 * tek tıkla az önce bulunduğu sekmeye geri döner.
 */
function BackToPreviousTab() {
  const { colors, fontFamily } = useNetworkTheme();
  const pathname = usePathname();
  const router = useRouter();
  const history = useRef<string[]>([]);
  const [previous, setPrevious] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== "web" || !(pathname in TAB_LABELS)) return;
    const list = history.current;
    if (list[list.length - 1] !== pathname) {
      list.push(pathname);
      if (list.length > 20) list.shift();
    }
    setPrevious(list.length > 1 ? list[list.length - 2] : null);
  }, [pathname]);
  if (Platform.OS !== "web" || !previous) return null;
  const goBack = () => {
    const list = history.current;
    list.pop();
    const target = list[list.length - 1];
    setPrevious(list.length > 1 ? list[list.length - 2] : null);
    if (target) router.navigate(target as never);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Önceki sekmeye dön: ${TAB_LABELS[previous] ?? ""}`}
      onPress={goBack}
      style={{
        position: "absolute",
        top: 10,
        right: 14,
        zIndex: 50,
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      }}
    >
      <MaterialIcons name="arrow-back" size={18} color={colors.accent} />
      <Text style={{ color: colors.accent, fontWeight: "700", fontFamily }}>
        {TAB_LABELS[previous] ?? "Geri"}
      </Text>
    </Pressable>
  );
}

export default function TabLayout() {
  const { colors, fontFamily } = useNetworkTheme();
  const shell = useWebShell();
  const { design } = useNetworkDesign();
  const { authState } = useNetworkAuth();
  if (authState === "loading")
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  if (authState !== "authenticated") return <Redirect href="/auth/login" />;
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: shell
          ? { display: "none" }
          : {
          height: 68,
          paddingTop: 8,
          paddingBottom: 10,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
            },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", fontFamily },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Akış",
          tabBarIcon: ({ color, size, focused }) => <AnimatedTabIcon name={design.icons.feed} color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: "Keşfet",
          tabBarIcon: ({ color, size, focused }) => <AnimatedTabIcon name={design.icons.discover} color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="compose"
        options={{
          title: "Paylaş",
          href: null,
          tabBarIcon: ({ color, size, focused }) => <AnimatedTabIcon name={design.icons.compose} color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: "Odalar",
          href: null,
          tabBarIcon: ({ color, size, focused }) => <AnimatedTabIcon name="forum" color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="stream"
        options={{
          title: "Stream",
          href: null,
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="sensors" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Mesajlar",
          href: null,
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name={design.icons.messages} color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profil",
          tabBarIcon: ({ color, size, focused }) => <AnimatedTabIcon name={design.icons.profile} color={color} size={size} focused={focused} />,
        }}
      />
    </Tabs>
    <BackToPreviousTab />
    </View>
  );
}

function AnimatedTabIcon({
  name,
  color,
  size,
  focused,
}: {
  name: React.ComponentProps<typeof MaterialIcons>["name"];
  color: ColorValue;
  size: number;
  focused: boolean;
}) {
  const scale = useRef(new Animated.Value(focused ? 1.08 : 1)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: focused ? 1.08 : 1, useNativeDriver: true, speed: 18, bounciness: 7 }).start();
  }, [focused, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <MaterialIcons name={name} color={color} size={size} />
    </Animated.View>
  );
}

