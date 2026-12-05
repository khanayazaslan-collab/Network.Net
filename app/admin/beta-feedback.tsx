import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { apiErrorMessage, getBetaFeedback, updateBetaFeedback } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

type Item = Awaited<ReturnType<typeof getBetaFeedback>>["feedback"][number];
const labels = { bug: "Hata", idea: "Fikir", usability: "Kullanım deneyimi", other: "Diğer" } as const;

export default function BetaFeedbackAdminScreen() {
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try { setItems((await getBetaFeedback()).feedback); }
    catch (cause) { setError(apiErrorMessage(cause, "Geri bildirimler alınamadı.")); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const setStatus = async (item: Item, status: Item["status"]) => {
    try { await updateBetaFeedback(item.id, status); await load(); }
    catch (cause) { setError(apiErrorMessage(cause, "Durum güncellenemedi.")); }
  };
  if (user?.role !== "owner") return <NetworkScreen scroll><NetworkHeader title="Erişim yok" onBack={() => safeBack(router)} /><Text style={{ color: colors.muted }}>Bu yönetim alanı yalnızca Docka hesabına açıktır.</Text></NetworkScreen>;
  return <NetworkScreen scroll>
    <NetworkHeader title="Açık beta · Geri bildirimler" onBack={() => safeBack(router)} right={<NetworkButton label="Yenile" kind="quiet" onPress={() => void load()} />} />
    <NetworkInlineMessage message={error} />
    {loading ? <ActivityIndicator color={colors.accent} /> : items.length === 0 ? <Text style={{ color: colors.muted }}>Henüz geri bildirim yok.</Text> : items.map((item) => <NetworkCard key={item.id} style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Text style={{ color: colors.text, fontWeight: "800" }}>#{item.id} · {labels[item.category]}</Text><Text style={{ color: colors.muted }}>{item.status === "open" ? "Açık" : item.status === "reviewing" ? "İnceleniyor" : "Çözüldü"}</Text></View>
      <Text style={{ color: colors.muted, marginTop: 5 }}>{item.displayName}{item.username ? ` · @${item.username}` : ""} · {new Date(item.createdAt).toLocaleString("tr-TR")}</Text>
      <Text style={{ color: colors.text, lineHeight: 21, marginTop: 10 }}>{item.message}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {item.status !== "reviewing" ? <NetworkButton label="İnceleniyor" kind="secondary" onPress={() => void setStatus(item, "reviewing")} /> : null}
        {item.status !== "resolved" ? <NetworkButton label="Çözüldü" onPress={() => void setStatus(item, "resolved")} /> : null}
        {item.status !== "open" ? <NetworkButton label="Açık" kind="quiet" onPress={() => void setStatus(item, "open")} /> : null}
      </View>
    </NetworkCard>)}
  </NetworkScreen>;
}
