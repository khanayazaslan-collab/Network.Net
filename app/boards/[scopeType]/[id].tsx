import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Linking } from "react-native";
import type { NetworkBoardItem } from "@shared/network";
import { NetworkButton, NetworkCard, NetworkEmpty, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { addSharedBoardItem, apiErrorMessage, getSharedBoard, removeSharedBoardItem } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useNetworkAuth } from "@/lib/network-auth";
import { safeBack } from "@/lib/safe-back";

export default function SharedBoardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ scopeType: string; id: string }>();
  const scopeType = params.scopeType === "club" || params.scopeType === "conversation" ? params.scopeType : null;
  const scopeId = Number(params.id);
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [items, setItems] = useState<NetworkBoardItem[]>([]);
  const [boardTitle, setBoardTitle] = useState("Sonra Bak");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!scopeType || !Number.isSafeInteger(scopeId) || scopeId <= 0) { setError("Pano adresi geçersiz."); return; }
    try {
      const result = await getSharedBoard(scopeType, scopeId);
      setItems(result.items);
      setBoardTitle(result.board?.title ?? "Sonra Bak");
    } catch (cause) { setError(apiErrorMessage(cause, "Ortak pano yüklenemedi.")); }
  }, [scopeType, scopeId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const add = async () => {
    if (!scopeType || busy || !title.trim() || (!url.trim() && !note.trim())) return;
    setBusy(true); setError(null);
    try {
      await addSharedBoardItem(scopeType, scopeId, { url: url.trim(), title: title.trim(), note: note.trim() });
      setTitle(""); setUrl(""); setNote(""); await load();
    } catch (cause) { setError(apiErrorMessage(cause, "Pano öğesi eklenemedi. Yalnızca https bağlantıları kullan.")); }
    finally { setBusy(false); }
  };
  const remove = async (itemId: number) => {
    if (!scopeType) return;
    try { await removeSharedBoardItem(scopeType, scopeId, itemId); setItems((current) => current.filter((item) => item.id !== itemId)); }
    catch (cause) { setError(apiErrorMessage(cause, "Öğe kaldırılamadı.")); }
  };
  return (
    <NetworkScreen>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
        <NetworkHeader title={boardTitle} subtitle="Sohbet veya kulüp için ortak bağlantı panosu" onBack={() => safeBack(router)} />
        <NetworkInlineMessage message={error} />
        <NetworkCard>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17 }}>Birlikte sonra bakın</Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={160} placeholder="Bağlantı başlığı" placeholderTextColor={colors.muted} style={{ minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface, color: colors.text }} />
          <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" maxLength={2048} placeholder="https://... (isteğe bağlı)" placeholderTextColor={colors.muted} style={{ minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface, color: colors.text }} />
          <TextInput value={note} onChangeText={setNote} maxLength={500} multiline placeholder="Bağlantı veya sohbet notu" placeholderTextColor={colors.muted} style={{ minHeight: 70, marginTop: 8, padding: 12, borderRadius: 10, backgroundColor: colors.surface, color: colors.text, textAlignVertical: "top" }} />
          <NetworkButton label="Ortak panoya ekle" onPress={() => void add()} loading={busy} disabled={!title.trim() || (!url.trim() && !note.trim())} style={{ marginTop: 10 }} />
        </NetworkCard>
        {!items.length ? <NetworkEmpty title="Pano boş" body="Paylaşılan https bağlantıları burada sohbetin veya kulübün üyeleriyle birlikte durur." /> : items.map((item) => <NetworkCard key={item.id} style={{ marginTop: 10 }}>
          <Text style={{ color: colors.text, fontWeight: "800" }}>{item.title}</Text>
          {item.note ? <Text style={{ color: colors.muted, marginTop: 4 }}>{item.note}</Text> : null}
          {item.url ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.url!)}><Text selectable style={{ color: colors.accent, marginTop: 6 }}>{item.url}</Text></Pressable> : null}
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
            <Text style={{ flex: 1, color: colors.muted, fontSize: 12 }}>{item.addedByName} · {new Date(item.createdAt).toLocaleDateString("tr-TR")}</Text>
            {item.addedBy === user?.id ? <Pressable accessibilityRole="button" onPress={() => void remove(item.id)} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ color: colors.error, fontWeight: "700" }}>Kaldır</Text></Pressable> : null}
          </View>
        </NetworkCard>)}
      </ScrollView>
    </NetworkScreen>
  );
}
