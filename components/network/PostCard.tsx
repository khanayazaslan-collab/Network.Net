import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Pressable, Text, TextInput, View } from "react-native";
import type { NetworkComment, NetworkPost } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkAvatar, NetworkImage } from "./NetworkUI";
import { NetworkVideo } from "./NetworkVideo";
import { OwnerBadge } from "./OwnerBadge";
import { NetworkConfirm } from "./NetworkUI";
import { useNetworkAuth } from "@/lib/network-auth";
import {
  addPostComment,
  deletePostComment,
  deletePost,
  getPostComments,
  trackPostClick,
  trackPostView,
} from "@/lib/network-api";
import { playNetworkEffect } from "@/lib/network-effects";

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
  onLike: () => void | boolean | Promise<void | boolean>;
  onEdit?: () => void;
  onDelete?: () => void;
  onReport?: () => void;
  onAuthorPress?: () => void;
}) {
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<NetworkComment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentError, setCommentError] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const commentBusyRef = useRef(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<number | null>(null);
  const [deletePostPrompt, setDeletePostPrompt] = useState(false);
  const [postRemoved, setPostRemoved] = useState(false);
  const likeBusyRef = useRef(false);
  const heartScale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setTimeout(() => {
      void trackPostView(post.id, Math.min(Date.now() - startedAt, 300_000)).catch(
        () => undefined,
      );
    }, 2_000);
    return () => clearTimeout(timer);
  }, [post.id]);
  const openAuthor = () => {
    void trackPostClick(post.id).catch(() => undefined);
    onAuthorPress?.();
  };
  const toggleComments = async () => {
    const opening = !commentsOpen;
    setCommentsOpen(opening);
    setCommentError("");
    if (opening) {
      try {
        setComments((await getPostComments(post.id)).comments);
      } catch {
        setCommentError("Yorumlar yüklenemedi.");
      }
    }
  };
  const submitComment = async () => {
    const body = commentDraft.trim();
    if (!body || commentBusyRef.current) return;
    commentBusyRef.current = true;
    setCommentBusy(true);
    setCommentError("");
    try {
      const result = await addPostComment(post.id, body);
      setComments((current) => [...current, result.comment].slice(-100));
      setCommentDraft("");
      playNetworkEffect("comment");
    } catch {
      setCommentError("Yorum gönderilemedi.");
    } finally {
      commentBusyRef.current = false;
      setCommentBusy(false);
    }
  };
  const removeComment = async () => {
    if (deleteCommentTarget === null) return;
    const commentId = deleteCommentTarget;
    try {
      await deletePostComment(post.id, commentId);
      setComments((items) => items.filter((item) => item.id !== commentId));
      setCommentError("");
    } catch {
      setCommentError("Yorum silinemedi. Tekrar dene.");
    } finally {
      setDeleteCommentTarget(null);
    }
  };
  const removeOwnPost = async () => {
    try {
      await deletePost(post.id);
      setPostRemoved(true);
    } catch {
      setCommentError("Gönderi silinemedi. Tekrar dene.");
    } finally {
      setDeletePostPrompt(false);
    }
  };
  const handleLike = async () => {
    if (likeBusyRef.current) return;
    likeBusyRef.current = true;
    setLikeBusy(true);
    try {
      const succeeded = await onLike();
      if (succeeded === false || post.liked) return;
      Animated.sequence([
        Animated.spring(heartScale, { toValue: 1.18, speed: 24, bounciness: 7, useNativeDriver: true }),
        Animated.spring(heartScale, { toValue: 1, speed: 18, bounciness: 5, useNativeDriver: true }),
      ]).start();
      playNetworkEffect("like", { visual: false });
    } catch {
      // Parent surfaces the API error; keep failed likes quiet and retryable.
    } finally {
      likeBusyRef.current = false;
      setLikeBusy(false);
    }
  };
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
  if (postRemoved) return null;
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
        onPress={openAuthor}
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
            onPress={openAuthor}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yorumları aç"
            onPress={() => void toggleComments()}
            style={{ ...iconButton, flexDirection: "row", gap: 5, paddingHorizontal: 8 }}
          >
            <MaterialIcons name="chat-bubble-outline" size={20} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: "700" }}>{commentsOpen ? comments.length : "Yorum"}</Text>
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
        {commentsOpen ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 10, gap: 8 }}>
            {comments.map((comment) => (
              <View key={comment.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, backgroundColor: colors.background, borderRadius: 10, padding: 9 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12 }}>{comment.authorName}</Text>
                  <Text style={{ color: colors.text, marginTop: 2 }}>{comment.body}</Text>
                </View>
                {user?.id === comment.authorId ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Kendi yorumunu sil" onPress={() => setDeleteCommentTarget(comment.id)} style={iconButton}>
                    <MaterialIcons name="delete-outline" size={18} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {commentError ? <Text style={{ color: colors.error, fontSize: 12 }}>{commentError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <TextInput
                value={commentDraft}
                onChangeText={setCommentDraft}
                onSubmitEditing={() => void submitComment()}
                returnKeyType="send"
                blurOnSubmit
                editable={!commentBusy}
                maxLength={1000}
                placeholder="Yorum yaz…"
                placeholderTextColor={colors.muted}
                style={{ flex: 1, minHeight: 42, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.background, color: colors.text }}
              />
              <Pressable accessibilityRole="button" accessibilityLabel="Yorumu gönder" accessibilityState={{ disabled: commentBusy || !commentDraft.trim(), busy: commentBusy }} disabled={commentBusy || !commentDraft.trim()} onPress={() => void submitComment()} style={{ minWidth: 50, minHeight: 42, alignItems: "center", justifyContent: "center" }}>
                {commentBusy ? <ActivityIndicator size="small" color={colors.accent} /> : <MaterialIcons name="send" size={20} color={colors.accent} />}
              </Pressable>
            </View>
          </View>
        ) : null}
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
            accessibilityState={{ disabled: likeBusy, busy: likeBusy, selected: post.liked }}
            disabled={likeBusy}
            onPress={() => void handleLike()}
            style={{
              ...iconButton,
              flexDirection: "row",
              gap: 6,
              paddingHorizontal: 10,
              backgroundColor: post.liked ? colors.accentSoft : "transparent",
              opacity: likeBusy ? 0.65 : 1,
            }}
          >
            <Animated.View style={{ transform: [{ scale: heartScale }] }}>
              <MaterialIcons
                name={post.liked ? "favorite" : "favorite-border"}
                size={21}
                color={post.liked ? colors.error : colors.muted}
              />
            </Animated.View>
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
          {onDelete || user?.id === post.author.id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gönderiyi sil"
              onPress={onDelete ?? (() => setDeletePostPrompt(true))}
              style={iconButton}
            >
              <MaterialIcons name="delete-outline" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <NetworkConfirm visible={deleteCommentTarget !== null} title="Yorum silinsin mi?" body="Yalnızca kendi yorumunu silebilirsin. Bu işlem geri alınamaz." confirmLabel="Yorumu sil" danger onCancel={() => setDeleteCommentTarget(null)} onConfirm={() => void removeComment()} />
      <NetworkConfirm visible={deletePostPrompt} title="Gönderi silinsin mi?" body="Kendi gönderin ve ekli medyası silinecek. Bu işlem geri alınamaz." confirmLabel="Gönderiyi sil" danger onCancel={() => setDeletePostPrompt(false)} onConfirm={() => void removeOwnPost()} />
    </View>
  );
}
