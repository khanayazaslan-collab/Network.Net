import { MaterialIcons } from "@expo/vector-icons";
import { createContext, useContext, useRef } from "react";
import { Animated, Pressable, Text } from "react-native";
import { useNetworkTheme } from "@/lib/network-theme";

export const NavigationDrawerContext = createContext<(() => void) | null>(null);

export function useOpenNavigationDrawer() {
  return useContext(NavigationDrawerContext);
}

export function MenuButton({ onPress }: { onPress: () => void }) {
  const { colors } = useNetworkTheme();
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Gezinme menüsünü aç"
      hitSlop={8}
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, { toValue: 0.9, useNativeDriver: true, speed: 24 }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20 }).start()}
      style={{ minWidth: 82, height: 42, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 21, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <MaterialIcons name="menu" size={24} color={colors.text} />
      </Animated.View>
      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 13 }}>Menü</Text>
    </Pressable>
  );
}
