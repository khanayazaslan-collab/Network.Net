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
import { NETWORK_CATEGORIES } from "@shared/network";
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
  getFeedPreferences,
  saveFeedPreferences,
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
  const [feedMode, setFeedMode] = useState<"recommended" | "chronological">("recommended");
  const [feedCursor, setFeedCursor] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showFeedControls, setShowFeedControls] = useState(false);
  const [categoryPreferences, setCategoryPreferences] = useState<Array<{ slug: string; preference: "more" | "less"; expiresAt: string }>>([]);
  const load = useCallback(async (pull = false, selectedMode = feedMode, before?: number) => {
    if (pull) setRefreshing(true);
    else if (!before) setLoading(true);
    if (before) setLoadingMore(true);
    setError(null);
    try {
      const result = await feed({ mode: selectedMode, before });
      setPosts((current) => before ? [...current, ...result.posts.filter((post) => !current.some((item) => item.id === post.id))] : result.posts);
      setFeedCursor(result.nextCursor);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Akış yüklenemedi."));
    } finally {
      if (!before) setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [feedMode]);
  useEffect(() => {
    let active = true;
    void getFeedPreferences().then((preferences) => {
      if (!active) return;
      setFeedMode(preferences.mode);
      setCategoryPreferences(preferences.categories);
      void load(false, preferences.mode);
    }).catch(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);
  const updateMode = async (mode: "recommended" | "chronological") => {
    try {
      await saveFeedPreferences({ mode });
      setFeedMode(mode);
      setFeedCursor(null);
      await load(true, mode);
    } catch (cause) { setError(apiErrorMessage(cause, "Akış tercihi kaydedilemedi.")); }
  };
  const cycleCategoryPreference = async (slug: string) => {
    const current = categoryPreferences.find((item) => item.slug === slug)?.preference;
    const next = current === undefined ? "more" : current === "more" ? "less" : null;
    try {
      await saveFeedPreferences({ categories: [{ slug, preference: next, days: 3 }] });
      const result = await getFeedPreferences();
      setCategoryPreferences(result.categories);
      setNotice(next ? `${NETWORK_CATEGORIES.find((category) => category.slug === slug)?.label ?? slug}: ${next === "more" ? "daha çok" : "daha az"} · 3 gün` : "Konu tercihi temizlendi.");
    } catch (cause) { setError(apiErrorMessage(cause, "Konu tercihi kaydedilemedi.")); }
  };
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
      return true;
    } catch (cause) {
      setError(apiErrorMessage(cause, "Beğeni güncellenemedi."));
      return false;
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
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
          {(["recommended", "chronological"] as const).map((mode) => <Pressable key={mode} accessibilityRole="radio" accessibilityState={{ selected: feedMode === mode }} onPress={() => { if (feedMode !== mode) void updateMode(mode); }} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 14, borderRadius: 20, backgroundColor: feedMode === mode ? colors.accentSoft : colors.surface }}><Text style={{ color: feedMode === mode ? colors.accent : colors.text, fontWeight: "800" }}>{mode === "recommended" ? "Önerilen" : "Sırayla"}</Text></Pressable>)}
          <Pressable accessibilityRole="button" onPress={() => setShowFeedControls((value) => !value)} style={{ marginLeft: "auto", minHeight: 40, justifyContent: "center", paddingHorizontal: 10 }}><Text style={{ color: colors.accent, fontWeight: "800" }}>{showFeedControls ? "Kapat" : "Akışımı ayarla"}</Text></Pressable>
        </View>
        {showFeedControls ? <View style={{ padding: 12, marginBottom: 10, borderRadius: 14, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.muted, marginBottom: 8 }}>Bir konuya dokun: daha çok → daha az → sıfırla. Tercih 3 gün sonra biter.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>{NETWORK_CATEGORIES.map((category) => {
            const preference = categoryPreferences.find((item) => item.slug === category.slug)?.preference;
            const label = preference === "more" ? `+ ${category.label}` : preference === "less" ? `− ${category.label}` : category.label;
            return <Pressable key={category.slug} accessibilityRole="button" onPress={() => void cycleCategoryPreference(category.slug)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 10, borderRadius: 18, backgroundColor: preference ? colors.accentSoft : colors.background }}><Text style={{ color: preference ? colors.accent : colors.text }}>{label}</Text></Pressable>;
          })}</View>
        </View> : null}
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
              title="Takip akışında henüz gönderi yok."
              body="Takip ettiğin üyeler paylaşım yaptığında bu akışta görünür. Keşfet bölümünden üyeleri bulup takip edebilirsin."
              action={
                <NetworkButton
                  label="Üyeleri keşfet"
                  onPress={() => router.push("/(tabs)/discover")}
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
          {feedMode === "chronological" && feedCursor ? <NetworkButton label="Daha eski gönderileri yükle" kind="secondary" onPress={() => void load(false, feedMode, feedCursor)} loading={loadingMore} style={{ marginVertical: 12 }} /> : null}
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
