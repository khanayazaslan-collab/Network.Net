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
import type { NetworkConversation } from "@shared/network";
import {
  NetworkAvatar,
  NetworkCard,
  NetworkEmpty,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { apiErrorMessage, getConversations } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
export default function MessagesScreen() {
  const router = useRouter();
  const { colors, fontFamily } = useNetworkTheme();
  const [conversations, setConversations] = useState<NetworkConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setConversations((await getConversations()).conversations);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Mesajlar yüklenemedi."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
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
          title="Mesajlar"
          subtitle="Bire bir, üye erişimli sohbet"
        />
        <DesignBlocks page="messages" slot="top" />
        <DesignPageBody page="messages">
          <NetworkInlineMessage message={error} />
          {loading ? (
            <ActivityIndicator
              color={colors.accent}
              style={{ marginTop: 36 }}
            />
          ) : conversations.length === 0 ? (
            <NetworkEmpty
              title="Henüz konuşma yok."
              body="Keşfet bölümünden bir üyeyi açıp mesaj başlatabilirsin. Sohbetler uçtan uca şifreli değildir."
            />
          ) : (
            <NetworkCard>
              {conversations.map((conversation) => (
                <Pressable
                  key={conversation.id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/messages/${conversation.id}`)}
                  style={{
                    minHeight: 76,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  }}
                >
                  <NetworkAvatar
                    name={conversation.other.displayName}
                    mediaId={conversation.other.avatarId}
                    size={46}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 15,
                      }}
                    >
                      {conversation.other.displayName}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: colors.muted,
                        fontSize: 13,
                        marginTop: 4,
                      }}
                    >
                      {conversation.lastMessage || "Yeni konuşma"}
                    </Text>
                  </View>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    {new Date(conversation.updatedAt).toLocaleDateString(
                      "tr-TR",
                    )}
                  </Text>
                </Pressable>
              ))}
            </NetworkCard>
          )}
        </DesignPageBody>
        <DesignBlocks page="messages" slot="bottom" />
      </ScrollView>
    </NetworkScreen>
  );
}
