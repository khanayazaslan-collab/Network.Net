import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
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
import { apiErrorMessage, getMessages, sendMessage } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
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
          />
          <NetworkInlineMessage message={error} />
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
                  <Text
                    style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}
                  >
                    {item.body}
                  </Text>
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
