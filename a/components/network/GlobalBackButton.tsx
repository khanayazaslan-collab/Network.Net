import { MaterialIcons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { Pressable, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeBack } from "@/lib/safe-back";
import { useNetworkTheme } from "@/lib/network-theme";

const NO_BUTTON = new Set([
  "/",
  "/discover",
  "/compose",
  "/rooms",
  "/messages",
  "/profile",
]);

/**
 * Sekme dışındaki her ekranda (profil, ayarlar, yönetim, sohbet…) sağ üstte çalışan "Geri" düğmesi.
 * Sekme ekranlarında sekmelerin kendi "önceki sekmeye dön" düğmesi vardır; auth ve oda ekranları kendi düğmesini çizer.
 */
export function GlobalBackButton() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, fontFamily } = useNetworkTheme();
  if (
    NO_BUTTON.has(pathname) ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/oauth") ||
    pathname.startsWith("/room/")
  )
    return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Geri dön"
      onPress={() => safeBack(router)}
      style={{
        position: "absolute",
        top: insets.top + 8,
        right: 14,
        zIndex: 200,
        minHeight: 42,
        paddingHorizontal: 14,
        borderRadius: 21,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        shadowColor: "#000",
        shadowOpacity: 0.14,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      }}
    >
      <MaterialIcons name="arrow-back" size={19} color={colors.accent} />
      <Text style={{ color: colors.accent, fontWeight: "800", fontFamily }}>
        Geri
      </Text>
    </Pressable>
  );
}
