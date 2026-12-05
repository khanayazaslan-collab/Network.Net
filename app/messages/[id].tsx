import { useCallback, useEffect, useRef, useState } from "react";
import { MaterialIcons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { NetworkMessage } from "@shared/network";
import {
  NetworkButton,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { addSharedBoardItem, apiErrorMessage, getMessages, sendMessage, startDirectCall } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import { playNetworkEffect } from "@/lib/network-effects";
export default function ConversationScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = Number(params.id);
  const [messages, setMessages] = useState<NetworkMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingMessageId, setSavingMessageId] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const load = useCallback(
    async (initial = false) => {
      if (!Number.isInteger(conversationId)) return;
      if (initial) setLoading(true);
      try {
        const after = messages.length
          ? messages[messages.length - 1]?.id
          : undefined;
        const result = await getMessages(conversationId, after);
        if (result.messages.length)
          setMessages((current) => {
            const seen = new Set(current.map((message) => message.id));
            return [
              ...current,
              ...result.messages.filter((message) => !seen.has(message.id)),
            ];
          });
      } catch (cause) {
        if ((cause as { name?: string }).name !== "AbortError")
          setError(apiErrorMessage(cause, "Mesajlar alınamadı."));
      } finally {
        if (initial) setLoading(false);
      }
    },
    [conversationId, messages],
  );
  useEffect(() => {
    load(true).catch(() => undefined);
  }, [conversationId]);
  useFocusEffect(
    useCallback(() => {
      let interval: ReturnType<typeof setInterval> | null = null;
      const start = () => {
        if (AppState.currentState === "active")
          interval = setInterval(
            () => load(false).catch(() => undefined),
            2000,
          );
      };
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          if (!interval)
            interval = setInterval(
              () => load(false).catch(() => undefined),
              2000,
            );
        } else if (interval) {
          clearInterval(interval);
          interval = null;
        }
      });
      start();
      return () => {
        if (interval) clearInterval(interval);
        subscription.remove();
      };
    }, [load]),
  );
  useEffect(() => () => controllerRef.current?.abort(), []);
  const submit = async () => {
    const body = draft.trim();
    if (!body || body.length > 2000 || sending) {
      if (body.length > 2000) setError("Mesaj 2000 karakteri aşamaz.");
      return;
    }
    setError(null);
    const controller = new AbortController();
    controllerRef.current = controller;
    setSending(true);
    try {
      const result = await sendMessage(conversationId, body, controller.signal);
      setMessages((current) =>
        current.some((item) => item.id === result.message.id)
          ? current
          : [...current, result.message],
      );
      setDraft("");
    } catch (cause) {
      if ((cause as { name?: string }).name !== "AbortError")
        setError(apiErrorMessage(cause, "Mesaj gönderilemedi."));
    } finally {
      setSending(false);
      controllerRef.current = null;
    }
  };
  const call = async (kind: "voice" | "video") => {
    setError(null);
    try {
      const result = await startDirectCall(conversationId, kind);
      playNetworkEffect("call");
      router.push(`/room/${result.roomId}` as never);
    } catch (cause) {
      setError(apiErrorMessage(cause, kind === "video" ? "Görüntülü arama başlatılamadı." : "Sesli arama başlatılamadı."));
    }
  };
  const saveMessage = async (message: NetworkMessage) => {
    if (savingMessageId !== null) return;
    setSavingMessageId(message.id); setError(null); setNotice(null);
    try {
      await addSharedBoardItem("conversation", conversationId, { title: "Sohbetten not", note: message.body.slice(0, 500) });
      setNotice("Mesaj ortak panoya eklendi.");
    } catch (cause) { setError(apiErrorMessage(cause, "Mesaj panoya eklenemedi.")); }
    finally { setSavingMessageId(null); }
  };
  return (
    <NetworkScreen>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={{ paddingHorizontal: 20, paddingTop: 12, flex: 1 }}>
          <NetworkHeader
            title="Sohbet"
            subtitle="Yakın gerçek zamanlı HTTP delta polling · websocket değil"
            onBack={() => safeBack(router)}
            right={
              <View style={{ flexDirection: "row", gap: 4 }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Sesli ara" onPress={() => void call("voice")} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}>
                  <MaterialIcons name="call" size={21} color={colors.accent} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Görüntülü ara" onPress={() => void call("video")} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}>
                  <MaterialIcons name="videocam" size={22} color={colors.accent} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Ortak panoyu aç" onPress={() => router.push(`/boards/conversation/${conversationId}` as never)} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}>
                  <MaterialIcons name="bookmark-border" size={22} color={colors.accent} />
                </Pressable>
              </View>
            }
          />
          <NetworkInlineMessage message={error} />
          <NetworkInlineMessage message={notice} kind="success" />
          {loading ? (
            <ActivityIndicator
              color={colors.accent}
              style={{ marginTop: 32 }}
            />
          ) : (
            <FlatList
              data={messages}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{
                paddingVertical: 10,
                flexGrow: 1,
                justifyContent: messages.length ? "flex-end" : "center",
              }}
              renderItem={({ item }) => (
                <View
                  style={{
                    alignSelf:
                      item.senderId === user?.id ? "flex-end" : "flex-start",
                    maxWidth: "84%",
                    backgroundColor:
                      item.senderId === user?.id
                        ? colors.accentSoft
                        : colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 11,
                    marginVertical: 4,
                  }}
                >
                  {(() => {
                    const match = /^\[\[network-call:(voice|video):([a-f0-9]{12})\]\]$/.exec(item.body);
                    if (match) return (
                      <Pressable accessibilityRole="button" onPress={() => router.push(`/room/${match[2]}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 42 }}>
                        <MaterialIcons name={match[1] === "video" ? "videocam" : "call"} size={20} color={colors.accent} />
                        <Text style={{ color: colors.text, fontWeight: "800" }}>{item.senderId === user?.id ? "Aramaya dön" : match[1] === "video" ? "Gelen görüntülü arama · Katıl" : "Gelen sesli arama · Katıl"}</Text>
                      </Pressable>
                    );
                    return <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{item.body}</Text>;
                  })()}
                  {!/^\[\[network-call:(voice|video):[a-f0-9]{12}\]\]$/.test(item.body) ? <Pressable accessibilityRole="button" disabled={savingMessageId !== null} onPress={() => void saveMessage(item)} style={{ alignSelf: "flex-start", minHeight: 34, justifyContent: "center", paddingHorizontal: 4 }}><Text style={{ color: colors.accent, fontSize: 12, fontWeight: "700" }}>{savingMessageId === item.id ? "Ekleniyor…" : "Ortak panoya kaydet"}</Text></Pressable> : null}
                  <Text
                    style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}
                  >
                    {new Date(item.createdAt).toLocaleTimeString("tr-TR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
              )}
              ListEmptyComponent={
                <Text
                  style={{
                    color: colors.muted,
                    textAlign: "center",
                    lineHeight: 21,
                  }}
                >
                  Bu konuşmada henüz mesaj yok.
                </Text>
              }
            />
          )}
          <View
            style={{
              paddingVertical: 8,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <NetworkField
              label="Mesaj"
              value={draft}
              onChangeText={setDraft}
              placeholder="Bir şey yaz..."
              multiline
              maxLength={2000}
            />
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                justifyContent: "flex-end",
              }}
            >
              {sending ? (
                <NetworkButton
                  label="Gönderimi iptal et"
                  kind="quiet"
                  onPress={() => controllerRef.current?.abort()}
                />
              ) : null}
              <NetworkButton
                label="Gönder"
                onPress={submit}
                loading={sending}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </NetworkScreen>
  );
}
