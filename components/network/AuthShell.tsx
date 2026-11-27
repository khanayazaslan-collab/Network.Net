import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkScreen } from "./NetworkUI";
import { safeBack } from "@/lib/safe-back";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { colors } = useNetworkTheme();
  const router = useRouter();
  return (
    <NetworkScreen
      scroll
      contentStyle={{ maxWidth: 520, width: "100%", alignSelf: "center" }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        onPress={() =>
          router.canGoBack() ? safeBack(router) : router.replace("/auth/login")
        }
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
        }}
      >
        <MaterialIcons name="arrow-back" size={20} color={colors.accent} />
        <Text style={{ color: colors.accent, fontWeight: "700" }}>Geri</Text>
      </Pressable>
      <View style={{ paddingTop: 20, paddingBottom: 22 }}>
        <Text
          style={{
            color: colors.accent,
            fontSize: 13,
            fontWeight: "800",
            letterSpacing: 1.4,
          }}
        >
          NETWORK · KAPALI BETA
        </Text>
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 34,
            lineHeight: 40,
            fontWeight: "700",
            marginTop: 10,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            color: colors.muted,
            fontSize: 16,
            lineHeight: 23,
            marginTop: 9,
          }}
        >
          {subtitle}
        </Text>
      </View>
      {children}
      {footer ? <View style={{ marginTop: 18 }}>{footer}</View> : null}
    </NetworkScreen>
  );
}
