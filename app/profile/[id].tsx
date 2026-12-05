import { DesignBlocks } from "@/components/design/DesignBlocks";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { NetworkPost, NetworkUser } from "@shared/network";
import { ProfileHero } from "@/components/network/ProfileHero";
import { PostCard } from "@/components/network/PostCard";
import {
  NetworkButton,
  NetworkConfirm,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ReportDialog } from "@/components/network/ReportDialog";
import {
  apiErrorMessage,
  blockUser,
  followUser,
  getUser,
  startConversation,
  toggleLike,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
export default function ProfileDetailScreen() {
  const router = useRouter();
  const { colors, fontFamily } = useNetworkTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const memberId = Number(params.id);
  const [member, setMember] = useState<NetworkUser | null>(null);
  const [posts, setPosts] = useState<NetworkPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    getUser(memberId)
      .then((result) => {
        setMember(result.user);
        setPosts(result.posts);
      })
      .catch((cause) => setError(apiErrorMessage(cause, "Profil yüklenemedi.")))
      .finally(() => setLoading(false));
  }, [memberId]);
  const follow = async () => {
    if (!member) return;
    try {
      const result = await followUser(member.id);
      setMember({ ...member, following: result.following });
    } catch (cause) {
      setError(apiErrorMessage(cause, "Takip güncellenemedi."));
    }
  };
  const block = async () => {
    if (!member) return;
    try {
      await blockUser(member.id);
      safeBack(router);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Üye engellenemedi."));
    } finally {
      setBlockOpen(false);
    }
  };
  const message = async () => {
    if (!member) return;
    try {
      const result = await startConversation(member.id);
      router.push(`/messages/${result.conversationId}`);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Sohbet başlatılamadı."));
    }
  };
  if (loading)
    return (
      <NetworkScreen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      </NetworkScreen>
    );
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Üye profili" onBack={() => safeBack(router)} />
      <DesignBlocks page="profile" slot="top" />
      <DesignPageBody page="profile">
        <NetworkInlineMessage message={error} />
        <NetworkInlineMessage message={notice} kind="success" />
        {member ? (
          <>
            <ProfileHero
              user={member}
              actions={
                <>
                  <NetworkButton
                    label={member.following ? "Takipte" : "Takip et"}
                    kind={member.following ? "secondary" : "primary"}
                    onPress={follow}
                  />
                  <NetworkButton
                    label="Mesaj"
                    kind="secondary"
                    onPress={message}
                    icon="chat-bubble-outline"
                  />
                  <NetworkButton
                    label="Engelle"
                    kind="quiet"
                    onPress={() => setBlockOpen(true)}
                  />
                </>
              }
            />
            <Text
              style={{
                color: colors.text,
                fontFamily,
                fontSize: 21,
                fontWeight: "700",
                marginBottom: 10,
              }}
            >
              Gönderiler
            </Text>
            {posts.length ? (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onLike={async () => {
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
                  }}
                  onReport={() => setReportOpen(true)}
                />
              ))
            ) : (
              <Text style={{ color: colors.muted }}>
                Bu üyenin görünür bir gönderisi yok.
              </Text>
            )}
            <NetworkButton
              label="Profili bildir"
              kind="quiet"
              onPress={() => setReportOpen(true)}
              style={{ marginTop: 12 }}
            />
          </>
        ) : null}
      </DesignPageBody>
      <DesignBlocks page="profile" slot="bottom" />
      <NetworkConfirm
        visible={blockOpen}
        title="Üye engellensin mi?"
        body="Profil, gönderiler ve mesaj erişimi kısıtlanır."
        confirmLabel="Engelle"
        danger
        onCancel={() => setBlockOpen(false)}
        onConfirm={block}
      />
      <ReportDialog
        visible={reportOpen}
        userId={member?.id}
        onClose={() => setReportOpen(false)}
        onDone={(message) => {
          setReportOpen(false);
          setNotice(message);
        }}
      />
    </NetworkScreen>
  );
}
