import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { NetworkNotification } from "@shared/network";
import {
  NetworkCard,
  NetworkEmpty,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { getNotifications, markNotificationsRead } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import { playNetworkEffect } from "@/lib/network-effects";

const TITLES: Record<NetworkNotification["kind"], string> = {
  message: "Yeni mesaj",
  like: "Yeni beğeni",
  comment: "Yeni yorum",
  follow: "Yeni takipçi",
  call: "Gelen arama",
  update: "NETWORK güncellemesi",
  event: "Kulüp etkinliği",
};

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [items, setItems] = useState<NetworkNotification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);
  const newestId = useRef(0);
  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await getNotifications();
      const nextId = Math.max(0, ...result.notifications.map((item) => item.id));
      if (loadedOnce.current && nextId > newestId.current)
        playNetworkEffect("notification");
      newestId.current = Math.max(newestId.current, nextId);
      loadedOnce.current = true;
      setItems(result.notifications);
      await markNotificationsRead();
    } catch {
      setError("Bildirimler yüklenemedi.");
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const open = (item: NetworkNotification) => {
    if ((item.kind === "message" || item.kind === "call") && item.entityId)
      router.push(`/messages/${item.entityId}` as never);
    else if (item.kind === "update") router.push("/(tabs)" as never);
    else if (item.kind === "event" && item.entityId) router.push(`/clubs/${item.entityId}` as never);
    else if (item.kind === "follow" && item.actorId)
      router.push(`/profile/${item.actorId}` as never);
    else router.push("/(tabs)" as never);
  };

  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Bildirimler" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      {items.length === 0 && !error ? (
        <NetworkEmpty title="Henüz bildirim yok" body="Mesaj, beğeni, yorum ve takip bildirimleri burada görünür." />
      ) : items.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item)}>
          <NetworkCard>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <MaterialIcons
                name={item.kind === "message" ? "mail-outline" : item.kind === "like" ? "favorite-border" : item.kind === "comment" ? "chat-bubble-outline" : item.kind === "call" ? "call" : item.kind === "event" ? "event" : item.kind === "update" ? "system-update" : "person-add-alt"}
                size={22}
                color={colors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "800" }}>{TITLES[item.kind]}</Text>
                <Text style={{ color: colors.muted, marginTop: 3 }}>
                  {item.actorName ?? "Bir üye"} · {new Date(item.createdAt).toLocaleString("tr-TR")}
                </Text>
              </View>
              {!item.readAt ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
            </View>
          </NetworkCard>
        </Pressable>
      ))}
    </NetworkScreen>
  );
}
