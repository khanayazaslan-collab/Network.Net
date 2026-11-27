import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import type { NetworkUser } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar, NetworkButton } from "./NetworkUI";
import { OwnerBadge } from "./OwnerBadge";

export function MemberRow({
  user,
  onPress,
  onFollow,
  onBlock,
  actionLabel,
}: {
  user: NetworkUser;
  onPress?: () => void;
  onFollow?: () => void;
  onBlock?: () => void;
  actionLabel?: string;
}) {
  const { colors } = useNetworkTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
        paddingVertical: 8,
      }}
    >
      <NetworkAvatar
        name={user.displayName}
        mediaId={user.avatarId}
        size={44}
      />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
            {user.displayName}
          </Text>
          <OwnerBadge user={user} />
        </View>
        <Text
          numberOfLines={1}
          style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}
        >
          {user.bio || "Henüz biyografi yok."}
        </Text>
      </View>
      {actionLabel && onFollow ? (
        <NetworkButton
          label={actionLabel}
          kind="secondary"
          onPress={onFollow}
        />
      ) : onBlock ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Üyeyi engelle"
          onPress={onBlock}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="block" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}
