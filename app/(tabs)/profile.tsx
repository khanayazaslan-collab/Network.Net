import { Link, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View, Platform } from "react-native";
import { canStaff } from "@/lib/network-staff";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { DesignBlocks } from "@/components/design/DesignBlocks";
import { PostCard } from "@/components/network/PostCard";
import {
  NetworkButton,
  NetworkCard,
  NetworkEmpty,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ProfileHero } from "@/components/network/ProfileHero";
import { useNetworkAuth } from "@/lib/network-auth";
import type { NetworkPost } from "@shared/network";
import { apiErrorMessage, myPosts, toggleLike } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
export default function ProfileScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user, signOut } = useNetworkAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<NetworkPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsLoadingMore, setPostsLoadingMore] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [postsCursor, setPostsCursor] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setPostsLoading(true);
      setPostsError(null);
      void myPosts()
        .then((result) => {
          if (!active) return;
          setPosts(result.posts);
          setPostsCursor(result.nextCursor);
        })
        .catch((cause) => {
          if (active)
            setPostsError(apiErrorMessage(cause, "Gönderilerin yüklenemedi."));
        })
        .finally(() => {
          if (active) setPostsLoading(false);
        });
      return () => {
        active = false;
      };
    }, [user?.id]),
  );
  if (!user) return null;
  const loadMorePosts = async () => {
    if (!postsCursor || postsLoadingMore) return;
    setPostsLoadingMore(true);
    setPostsError(null);
    try {
      const result = await myPosts(postsCursor);
      setPosts((items) => [...items, ...result.posts]);
      setPostsCursor(result.nextCursor);
    } catch (cause) {
      setPostsError(apiErrorMessage(cause, "Eski gönderiler yüklenemedi."));
    } finally {
      setPostsLoadingMore(false);
    }
  };
  const likePost = async (post: NetworkPost) => {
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
      setPostsError(apiErrorMessage(cause, "Beğeni güncellenemedi."));
      return false;
    }
  };
  const logout = async () => {
    setError(null);
    setLoading(true);
    try {
      await signOut();
      router.replace("/auth/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Çıkış yapılamadı.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader
        title="Profil"
        subtitle="Hesabın ve görünürlük tercihlerin"
      />
      <DesignBlocks page="profile" slot="top" />
      <DesignPageBody page="profile">
        <ProfileHero
          user={user}
          hint={
            user.premiumUnlimited
              ? "Sahip hesabı · premium erişim tanımı sınırsız"
              : undefined
          }
          actions={
            <NetworkButton
              label="Profili düzenle"
              kind="secondary"
              onPress={() => router.push("/profile/edit")}
              icon="edit"
            />
          }
        />
        {(!user.avatarId || !user.bio.trim() || (user.followingCount ?? 0) === 0) ? <NetworkCard style={{ marginTop: 12, borderColor: colors.accent }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900" }}>Profilini tamamla</Text>
          <Text style={{ color: colors.muted, lineHeight: 20, marginTop: 4 }}>Sınıf arkadaşlarının seni tanımasına ve akışını kişiselleştirmeye yardımcı olur.</Text>
          {!user.avatarId ? <Text style={{ color: colors.muted, marginTop: 9 }}>• Profil fotoğrafı ekle</Text> : null}
          {!user.bio.trim() ? <Text style={{ color: colors.muted, marginTop: 5 }}>• Kendin hakkında kısa bir bilgi yaz</Text> : null}
          {(user.followingCount ?? 0) === 0 ? <Text style={{ color: colors.muted, marginTop: 5 }}>• Keşfet’ten ilgi duyduğun kişileri takip et</Text> : null}
          <NetworkButton label="Profili tamamla" kind="secondary" onPress={() => router.push((!user.avatarId || !user.bio.trim()) ? "/profile/edit" : "/(tabs)/discover")} style={{ marginTop: 10 }} />
        </NetworkCard> : null}
        <NetworkButton
          label={user.premiumTier ? `Premium · ${user.premiumTier.toUpperCase()}` : "Premium seviyelerini gör"}
          kind="secondary"
          icon="workspace-premium"
          onPress={() => router.push("/premium")}
          style={{ marginTop: 14 }}
        />
        <View style={{ marginTop: 22, marginBottom: 10 }}>
          <Text
            style={{ color: colors.text, fontSize: 21, fontWeight: "800" }}
          >
            Gönderilerim
          </Text>
          <Text style={{ color: colors.muted, marginTop: 4 }}>
            Daha önce paylaştığın yazı, fotoğraf ve videolar.
          </Text>
        </View>
        <NetworkInlineMessage message={postsError} />
        {postsLoading ? (
          <View style={{ paddingVertical: 24 }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : posts.length === 0 ? (
          <NetworkEmpty
            title="Henüz gönderi paylaşmadın."
            body="Paylaştığın netler burada tarih sırasıyla görünür."
          />
        ) : (
          <>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLike={() => likePost(post)}
                onAuthorPress={() => undefined}
              />
            ))}
            {postsCursor !== null ? (
              <NetworkButton
                label="Daha eski gönderileri yükle"
                kind="secondary"
                loading={postsLoadingMore}
                onPress={() => void loadMorePosts()}
                style={{ marginBottom: 16 }}
              />
            ) : null}
          </>
        )}
        <NetworkInlineMessage message={error} />
        <NetworkButton
          label="Ayarlar ve gizlilik"
          kind="secondary"
          onPress={() => router.push("/profile/settings")}
          style={{ marginTop: 8 }}
        />
        <NetworkButton
          label="Engellenen üyeler"
          kind="quiet"
          onPress={() => router.push("/profile/blocked")}
          style={{ marginTop: 4 }}
        />
        <NetworkButton
          label="Açık beta geri bildirimi gönder"
          kind="secondary"
          icon="rate-review"
          onPress={() => router.push("/beta-feedback" as never)}
          style={{ marginTop: 8 }}
        />
        {user.role !== "member" ? (
          <NetworkCard
            style={{ marginTop: 12, backgroundColor: colors.elevated }}
          >
            <Text
              style={{
                color: colors.text,
                fontWeight: "800",
                marginBottom: 10,
              }}
            >
              {user.role === "owner"
                ? "Kurucu / uygulama sahibi araçları"
                : "Yönetici araçları"}
            </Text>
            {canStaff(user, "invites.manage") ? (
              <NetworkButton
                label="Davetler"
                kind="secondary"
                onPress={() => router.push("/admin/invites")}
              />
            ) : null}
            {user.role === "owner" ? (
              <NetworkButton
                label="1.1.2 · Beta yönetim merkezi"
                kind="secondary"
                icon="dashboard"
                onPress={() => router.push("/admin" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {user.role === "admin" ? (
              <NetworkButton
                label="Hesap yönetimi"
                kind="secondary"
                icon="manage-accounts"
                onPress={() => router.push("/admin/accounts" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {user.role === "owner" ? (
              <NetworkButton
                label="Android güncelleme bildirimi"
                kind="secondary"
                icon="system-update"
                onPress={() => router.push("/admin/updates" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {canStaff(user, "content.moderate") ? (
              <NetworkButton
                label="Bildirimler"
                kind="quiet"
                onPress={() => router.push("/admin/reports")}
                style={{ marginTop: 4 }}
              />
            ) : null}
            {Platform.OS === "web" && canStaff(user, "design.edit") ? (
              <NetworkButton
                label="Görsel düzenleyici"
                kind="secondary"
                icon="palette"
                onPress={() => router.push("/admin/design" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {Platform.OS === "web" && user.role === "owner" ? (
              <NetworkButton
                label="Moderatör ekle / Ekip yönetimi"
                kind="quiet"
                icon="person-add"
                onPress={() => router.push("/admin/moderators" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
          </NetworkCard>
        ) : null}
        <NetworkButton
          label="Çıkış yap"
          kind="danger"
          onPress={logout}
          loading={loading}
          style={{ marginTop: 18 }}
        />
      </DesignPageBody>
      <DesignBlocks page="profile" slot="bottom" />
      <Link href="/auth/login" asChild>
        <Text
          style={{
            color: colors.muted,
            fontSize: 12,
            textAlign: "center",
            marginTop: 16,
          }}
        >
          Oturum sorununda giriş ekranına dön
        </Text>
      </Link>
    </NetworkScreen>
  );
}
