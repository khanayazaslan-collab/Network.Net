import { DesignBlocks } from "@/components/design/DesignBlocks";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { NetworkPost, NetworkUser } from "@shared/network";
import { MemberRow } from "@/components/network/MemberRow";
import { PostCard } from "@/components/network/PostCard";
import {
  NetworkButton,
  NetworkCard,
  NetworkConfirm,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ReportDialog } from "@/components/network/ReportDialog";
import {
  apiErrorMessage,
  blockUser,
  discover,
  followUser,
  toggleLike,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
export default function DiscoverScreen() {
  const router = useRouter();
  const { colors, fontFamily } = useNetworkTheme();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<NetworkUser[]>([]);
  const [posts, setPosts] = useState<NetworkPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<NetworkUser | null>(null);
  const [reportTarget, setReportTarget] = useState<NetworkUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const search = useCallback(async (term: string) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await discover(term);
      setUsers(term.trim() ? result.users : []);
      setPosts(result.posts);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Arama yapılamadı."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void search(""); }, [search]);
  const like = async (post: NetworkPost) => {
    try {
      const result = await toggleLike(post.id);
      setPosts((items) => items.map((item) => item.id === post.id
        ? { ...item, liked: result.liked, likeCount: result.likeCount }
        : item));
      return true;
    } catch (cause) {
      setError(apiErrorMessage(cause, "Beğeni güncellenemedi."));
      return false;
    }
  };
  const follow = async (member: NetworkUser) => {
    try {
      const result = await followUser(member.id);
      setUsers((items) =>
        items.map((item) =>
          item.id === member.id
            ? { ...item, following: result.following }
            : item,
        ),
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "Takip güncellenemedi."));
    }
  };
  const block = async () => {
    if (!blockTarget) return;
    try {
      await blockUser(blockTarget.id);
      setUsers((items) => items.filter((item) => item.id !== blockTarget.id));
      setNotice("Üye engellendi.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Üye engellenemedi."));
    } finally {
      setBlockTarget(null);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Keşfet" subtitle="Davetli üyeleri bul" />
      <NetworkButton label="Arkadaşlarla ortak akış oluştur" kind="secondary" onPress={() => router.push("/shared-feeds" as never)} style={{ marginBottom: 10 }} />
      <DesignBlocks page="discover" slot="top" />
      <DesignPageBody page="discover">
        <NetworkField
          label="Ara"
          value={query}
          onChangeText={setQuery}
          placeholder="İsim veya e-posta"
          onSubmitEditing={() => search(query.trim())}
          returnKeyType="search"
        />
        <NetworkButton
          label="Ara"
          onPress={() => search(query.trim())}
          loading={loading}
          icon="search"
        />
        <NetworkInlineMessage message={error} />
        <NetworkInlineMessage message={notice} kind="success" />
        {!loading && !query.trim() ? <Text style={{ color: colors.muted, lineHeight: 20, marginTop: 10 }}>Üyeleri aramak için ad veya kullanıcı adı gir. Gönderi keşfi aşağıda ayrı gösterilir.</Text> : null}
        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 28 }} />
        ) : users.length === 0 && query.trim().length > 0 && posts.length === 0 ? (
          <View style={{ paddingTop: 32 }}>
            <Text
              style={{
                color: colors.text,
                fontFamily,
                fontSize: 21,
                fontWeight: "700",
              }}
            >
              Sonuç yok.
            </Text>
            <Text
              style={{
                color: colors.muted,
                fontSize: 15,
                lineHeight: 22,
                marginTop: 7,
              }}
            >
              Aramayı başlatınca yalnızca sunucudan gelen gerçek üyeler
              gösterilir.
            </Text>
          </View>
        ) : users.length > 0 ? (
          <NetworkCard style={{ marginTop: 18 }}>
            {users.map((member) => (
              <View
                key={member.id}
                style={{ flexDirection: "row", alignItems: "center" }}
              >
                <View style={{ flex: 1 }}>
                  <MemberRow
                    user={member}
                    onPress={() => router.push(`/profile/${member.id}`)}
                    actionLabel={member.following ? "Takipte" : "Takip et"}
                    onFollow={() => follow(member)}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${member.displayName} üyesini bildir`}
                  onPress={() => setReportTarget(member)}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontSize: 18 }}>···</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${member.displayName} üyesini engelle`}
                  onPress={() => setBlockTarget(member)}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ))}
          </NetworkCard>
        ) : null}
        {users.length > 0 ? (
          <NetworkButton
            label="Üyeye dokunarak profili aç"
            kind="quiet"
            onPress={() => undefined}
            style={{ marginTop: 6 }}
          />
        ) : null}
        <Text
          style={{
            color: colors.text,
            fontFamily,
            fontSize: 21,
            fontWeight: "700",
            marginTop: 28,
            marginBottom: 12,
          }}
        >
          Gönderiler
        </Text>
        {!loading && posts.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
            Keşfedilecek gönderi bulunamadı.
          </Text>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onLike={() => like(post)}
              onAuthorPress={() => router.push(`/profile/${post.author.id}`)}
            />
          ))
        )}
      </DesignPageBody>
      <DesignBlocks page="discover" slot="bottom" />
      <NetworkConfirm
        visible={blockTarget !== null}
        title="Üye engellensin mi?"
        body="Bu üyenin profili, gönderileri ve mesaj erişimi kısıtlanır."
        confirmLabel="Engelle"
        danger
        onCancel={() => setBlockTarget(null)}
        onConfirm={block}
      />
      <ReportDialog
        visible={reportTarget !== null}
        userId={reportTarget?.id}
        onClose={() => setReportTarget(null)}
        onDone={(message) => {
          setReportTarget(null);
          setNotice(message);
        }}
      />
    </NetworkScreen>
  );
}
