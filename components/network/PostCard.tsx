import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import type { NetworkPost } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar, NetworkImage } from "./NetworkUI";
import { NetworkVideo } from "./NetworkVideo";
import { OwnerBadge } from "./OwnerBadge";

/**
 * Gönderi kartı (X'teki gibi): solda avatar sütunu, sağda ad/zaman, metin, medya ve
 * eylem satırı; Facebook'taki gibi yumuşak köşeli kart içinde.
 */
export function PostCard({
  post,
  onLike,
  onEdit,
  onDelete,
  onReport,
  onAuthorPress,
}: {
  post: NetworkPost;
  onLike: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onReport?: () => void;
  onAuthorPress?: () => void;
}) {
  const { colors } = useNetworkTheme();
  const time = new Date(post.createdAt).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
  });
  const visibility =
    post.visibility === "private"
      ? "Yalnızca ben"
      : post.visibility === "followers"
        ? "Takipçiler"
        : "Üyeler";
  const iconButton = {
    minHeight: 40,
    minWidth: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  } as const;
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        marginBottom: 12,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${post.author.displayName} profilini aç`}
        onPress={onAuthorPress}
      >
        <NetworkAvatar
          name={post.author.displayName}
          mediaId={post.author.avatarId}
          size={46}
        />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            onPress={onAuthorPress}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}
          >
            <Text
              numberOfLines={1}
              style={{ color: colors.text, fontWeight: "800", fontSize: 15.5 }}
            >
              {post.author.displayName}
            </Text>
            <OwnerBadge user={post.author} />
          </Pressable>
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            · {time} · {visibility}
          </Text>
          {onReport ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gönderiyi bildir"
              onPress={onReport}
              style={{ ...iconButton, marginLeft: "auto", marginTop: -8 }}
            >
              <MaterialIcons name="more-horiz" size={22} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {post.body ? (
          <Text
            style={{
              color: colors.text,
              fontSize: 16,
              lineHeight: 24,
              marginTop: 4,
            }}
          >
            {post.body}
          </Text>
        ) : null}
        {post.mediaId && post.mediaKind === "video" ? (
          <NetworkVideo
            mediaId={post.mediaId}
            style={{
              width: "100%",
              aspectRatio: 16 / 9,
              borderRadius: 16,
              marginTop: 12,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: colors.border,
            }}
          />
        ) : post.mediaId ? (
          <NetworkImage
            mediaId={post.mediaId}
            animated
            style={{
              width: "100%",
              aspectRatio: 1.35,
              borderRadius: 16,
              marginTop: 12,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          />
        ) : null}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginTop: 6,
            marginLeft: -8,
            gap: 4,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={post.liked ? "Beğeniyi kaldır" : "Gönderiyi beğen"}
            onPress={onLike}
            style={{
              ...iconButton,
              flexDirection: "row",
              gap: 6,
              paddingHorizontal: 10,
              backgroundColor: post.liked ? colors.accentSoft : "transparent",
            }}
          >
            <MaterialIcons
              name={post.liked ? "favorite" : "favorite-border"}
              size={21}
              color={post.liked ? colors.error : colors.muted}
            />
            <Text
              style={{
                color: post.liked ? colors.error : colors.muted,
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              {post.likeCount}
            </Text>
          </Pressable>
          {onEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gönderiyi düzenle"
              onPress={onEdit}
              style={{ ...iconButton, marginLeft: "auto" }}
            >
              <MaterialIcons name="edit" size={19} color={colors.muted} />
            </Pressable>
          ) : null}
          {onDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gönderiyi sil"
              onPress={onDelete}
              style={iconButton}
            >
              <MaterialIcons name="delete-outline" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
