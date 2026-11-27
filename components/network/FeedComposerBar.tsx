import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar } from "./NetworkUI";

/** Facebook tarzı "Aklında ne var?" kutusu: akışın tepesinde, tek dokunuşla paylaşıma gider. */
export function FeedComposerBar() {
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const router = useRouter();
  if (!user) return null;
  const first = user.displayName.split(" ")[0];
  const shortcut = (
    label: string,
    icon: keyof typeof MaterialIcons.glyphMap,
    color: string,
    path: string,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.navigate(path as never)}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 42,
        borderRadius: 12,
      }}
    >
      <MaterialIcons name={icon} size={22} color={color} />
      <Text style={{ color: colors.muted, fontWeight: "700", fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View
      style={{
        padding: 14,
        marginBottom: 12,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <NetworkAvatar name={user.displayName} mediaId={user.avatarId} size={44} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yeni gönderi yaz"
          onPress={() => router.navigate("/compose" as never)}
          style={{
            flex: 1,
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 18,
            borderRadius: 22,
            backgroundColor: colors.elevated,
          }}
        >
          <Text style={{ color: colors.muted, fontSize: 15.5 }}>
            Aklında ne var, {first}?
          </Text>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: "row",
          marginTop: 10,
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        {shortcut("Fotoğraf / video", "photo-library", colors.success, "/compose")}
        {shortcut("Oda aç", "graphic-eq", colors.accent, "/rooms")}
        {shortcut("Üye keşfet", "group-add", colors.warning, "/discover")}
      </View>
    </View>
  );
}
