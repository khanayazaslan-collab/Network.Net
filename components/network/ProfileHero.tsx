import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { NetworkUser } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar, NetworkImage } from "./NetworkUI";
import { OwnerBadge } from "./OwnerBadge";

const AVATAR_SIZE = 92;

/**
 * Twitter/X benzeri profil başlığı: 3:1 kapak, kapağın sol altına binen yuvarlak avatar,
 * sağda eylem düğmeleri, altında ad, kullanıcı adı, biyografi ve sayaçlar.
 */
export function ProfileHero({
  user,
  actions,
  hint,
}: {
  user: NetworkUser;
  actions?: ReactNode;
  hint?: string;
}) {
  const { colors, fontFamily } = useNetworkTheme();
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        backgroundColor: colors.surface,
        overflow: "hidden",
      }}
    >
      {user.coverId ? (
        <NetworkImage
          mediaId={user.coverId}
          animated
          accessibilityLabel={`${user.displayName} kapak görseli`}
          style={{ width: "100%", aspectRatio: 3 }}
        />
      ) : (
        <View
          style={{
            width: "100%",
            aspectRatio: 3,
            backgroundColor: colors.accentSoft,
          }}
        />
      )}
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-between",
            marginTop: -(AVATAR_SIZE / 2),
          }}
        >
          <View
            style={{
              borderWidth: 4,
              borderColor: colors.surface,
              borderRadius: (AVATAR_SIZE + 8) / 2,
              backgroundColor: colors.surface,
            }}
          >
            <NetworkAvatar
              name={user.displayName}
              mediaId={user.avatarId}
              animated
              size={AVATAR_SIZE}
            />
          </View>
          {actions ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingBottom: 6,
              }}
            >
              {actions}
            </View>
          ) : null}
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            marginTop: 10,
          }}
        >
          <Text
            style={{
              color: colors.text,
              fontFamily,
              fontSize: 22,
              fontWeight: "800",
              flexShrink: 1,
            }}
          >
            {user.displayName}
          </Text>
          <OwnerBadge user={user} />
        </View>
        <Text style={{ color: colors.muted, marginTop: 2 }}>
          {user.username ? `@${user.username}` : (user.email ?? "")}
        </Text>
        {user.bio ? (
          <Text
            style={{
              color: colors.text,
              fontSize: 15,
              lineHeight: 22,
              marginTop: 10,
            }}
          >
            {user.bio}
          </Text>
        ) : (
          <Text style={{ color: colors.muted, marginTop: 10 }}>
            {user.restricted
              ? "Bu profil gizli."
              : "Henüz biyografi eklenmedi."}
          </Text>
        )}
        {typeof user.followerCount === "number" ? (
          <View style={{ flexDirection: "row", gap: 18, marginTop: 12 }}>
            <Text style={{ color: colors.muted }}>
              <Text style={{ color: colors.text, fontWeight: "800" }}>
                {user.followingCount ?? 0}
              </Text>{" "}
              Takip
            </Text>
            <Text style={{ color: colors.muted }}>
              <Text style={{ color: colors.text, fontWeight: "800" }}>
                {user.followerCount}
              </Text>{" "}
              Takipçi
            </Text>
          </View>
        ) : null}
        {hint ? (
          <Text style={{ color: colors.accent, fontSize: 12, marginTop: 10 }}>
            {hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
