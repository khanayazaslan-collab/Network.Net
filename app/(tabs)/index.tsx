import { DesignBlocks } from "@/components/design/DesignBlocks";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import type { NetworkPost } from "@shared/network";
import { PostCard } from "@/components/network/PostCard";
import { FeedComposerBar } from "@/components/network/FeedComposerBar";
import { useWebShell } from "@/components/network/WebShell";
import {
  NetworkButton,
  NetworkConfirm,
  NetworkEmpty,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { NetworkStatusCard } from "@/components/network/NetworkStatusCard";
import { ReportDialog } from "@/components/network/ReportDialog";
import { EditPostDialog } from "@/components/network/EditPostDialog";
import {
  apiErrorMessage,
  deletePost,
  feed,
  toggleLike,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";

export default function FeedScreen() {
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { colors, fontFamily } = useNetworkTheme();
  const shell = useWebShell();
  const [posts, setPosts] = useState<NetworkPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [editTarget, setEditTarget] = useState<NetworkPost | null>(null);
  const [reportTarget, setReportTarget] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setPosts((await feed()).posts);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Akış yüklenemedi."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
  const like = async (post: NetworkPost) => {
    try {
      const result = await toggleLike(post.id);
      setPosts((items) =>
        items.map((item) =>
          item.id === post.id
            ? { ...item, liked: result.liked, likeCount: result.likeCount }
            : item,
        ),
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "Beğeni güncellenemedi."));
    }
  };
  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await deletePost(deleteTarget);
      setPosts((items) => items.filter((item) => item.id !== deleteTarget));
      setNotice("Gönderi silindi.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Gönderi silinemedi."));
    } finally {
      setDeleteTarget(null);
    }
  };
  const canModerate = user?.role === "owner" || user?.canEditContent === true;
  return (
    <NetworkScreen>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.accent}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 120,
        }}
      >
        <NetworkHeader
          title="Akış"
          subtitle="Davetli üyelerin sakin alanı"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Akışı yenile"
              onPress={() => load(true)}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: colors.accent, fontWeight: "800" }}>
                Yenile
              </Text>
            </Pressable>
          }
        />
        <DesignBlocks page="feed" slot="top" />
        <DesignPageBody page="feed">
          {shell ? <FeedComposerBar /> : null}
          <NetworkStatusCard compact />
          <NetworkInlineMessage message={error} />
          <NetworkInlineMessage message={notice} kind="success" />
          {loading ? (
            <View style={{ paddingVertical: 40 }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : posts.length === 0 ? (
            <NetworkEmpty
              title="Henüz bir gönderi yok."
              body="Davetli topluluğun ilk notunu paylaşabilirsin. Burada sahte kullanıcı veya örnek akış gösterilmiyor."
              action={
                <NetworkButton
                  label="İlk paylaşımı yaz"
                  onPress={() => router.push("/(tabs)/compose")}
                  style={{ marginTop: 18 }}
                />
              }
            />
          ) : (
            posts.map((post) => {
              const canManagePost = canModerate || user?.id === post.author.id;
              return (
                <PostCard
                  key={post.id}
                  post={post}
                  onLike={() => like(post)}
                  onAuthorPress={() =>
                    router.push(`/profile/${post.author.id}`)
                  }
                  onReport={() => setReportTarget(post.id)}
                  onEdit={canManagePost ? () => setEditTarget(post) : undefined}
                  onDelete={
                    canManagePost ? () => setDeleteTarget(post.id) : undefined
                  }
                />
              );
            })
          )}
        </DesignPageBody>
        <DesignBlocks page="feed" slot="bottom" />
      </ScrollView>
      <NetworkConfirm
        visible={deleteTarget !== null}
        title="Gönderi silinsin mi?"
        body={
          canModerate
            ? "Bu moderasyon işlemi geri alınamaz."
            : "Bu işlem geri alınamaz."
        }
        confirmLabel="Sil"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={remove}
      />
      <EditPostDialog
        post={editTarget}
        onClose={() => setEditTarget(null)}
        onDone={(updated) => {
          setPosts((items) =>
            items.map((item) => (item.id === updated.id ? updated : item)),
          );
          setEditTarget(null);
          setNotice("Gönderi güncellendi.");
        }}
      />
      <ReportDialog
        visible={reportTarget !== null}
        postId={reportTarget ?? undefined}
        onClose={() => setReportTarget(null)}
        onDone={(message) => {
          setReportTarget(null);
          setNotice(message);
        }}
      />
    </NetworkScreen>
  );
}
