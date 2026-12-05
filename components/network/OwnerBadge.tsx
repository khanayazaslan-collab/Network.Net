import { Text, View } from "react-native";
import type { NetworkUser } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkImage } from "./NetworkUI";
import { PREMIUM_PLANS } from "@shared/premium";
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
  if (user.premiumTier) {
    const plan = PREMIUM_PLANS.find((item) => item.tier === user.premiumTier);
    if (plan)
      return (
        <View
          accessibilityRole="image"
          accessibilityLabel={`${plan.title} premium üyesi`}
          style={{
            borderRadius: 9,
            paddingHorizontal: 7,
            paddingVertical: 3,
            borderWidth: 1,
            borderColor: colors.accent,
            backgroundColor: colors.accentSoft,
          }}
        >
          <Text style={{ color: colors.accent, fontSize: 9, fontWeight: "900" }}>
            {plan.title}
          </Text>
        </View>
      );
  }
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
