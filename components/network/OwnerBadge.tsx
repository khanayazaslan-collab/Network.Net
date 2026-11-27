import { Text, View } from "react-native";
import type { NetworkUser } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkImage } from "./NetworkUI";
export function OwnerBadge({ user }: { user: NetworkUser }) {
  const { colors } = useNetworkTheme();
  if (user.ownerBadge)
    return (
      <Text
        accessibilityRole="image"
        accessibilityLabel="Kurucu / uygulama sahibi"
        style={{
          color: colors.accent,
          backgroundColor: colors.accentSoft,
          borderColor: colors.border,
          borderWidth: 1,
          minWidth: 22,
          height: 22,
          lineHeight: 20,
          textAlign: "center",
          borderRadius: 11,
          fontSize: 15,
          fontWeight: "700",
        }}
      >
        𝓓
      </Text>
    );
  if (user.role === "moderator" && user.badgeMediaId)
    return (
      <View style={{ width: 22, height: 22 }}>
        <NetworkImage
          mediaId={user.badgeMediaId}
          accessibilityLabel={`${user.displayName} · moderatör rozeti`}
          style={{ width: 22, height: 22 }}
        />
      </View>
    );
  return null;
}
