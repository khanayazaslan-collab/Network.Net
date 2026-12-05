import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { apiErrorMessage, getMyBetaFeedback, submitBetaFeedback } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

const CATEGORIES = [
  ["bug", "Hata"], ["idea", "Fikir"], ["usability", "Kullanım deneyimi"], ["other", "Diğer"],
] as const;

export default function BetaFeedbackScreen() {
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number][0]>("idea");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Awaited<ReturnType<typeof getMyBetaFeedback>>["feedback"]>([]);
  const loadMine = useCallback(async () => {
    try { setMine((await getMyBetaFeedback()).feedback); } catch { /* Keep form usable if history is unavailable. */ }
  }, []);
  useEffect(() => { void loadMine(); }, [loadMine]);

  const submit = async () => {
    if (message.trim().length < 10 || busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await submitBetaFeedback(category, message.trim());
      setMessage("");
      setNotice("Geri bildirimin açık beta ekibine ulaştı. Teşekkürler.");
      await loadMine();
    } catch (cause) { setError(apiErrorMessage(cause, "Geri bildirim gönderilemedi.")); }
    finally { setBusy(false); }
  };

  return <NetworkScreen scroll>
    <NetworkHeader title="Açık beta geri bildirimi" onBack={() => safeBack(router)} />
    <NetworkInlineMessage message={error} />
    <NetworkInlineMessage message={notice} kind="success" />
    <NetworkCard>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800" }}>Neyi paylaşmak istersin?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {CATEGORIES.map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: category === value }} onPress={() => setCategory(value)} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 13, borderRadius: 20, backgroundColor: category === value ? colors.accentSoft : colors.background }}><Text style={{ color: category === value ? colors.accent : colors.text, fontWeight: "700" }}>{label}</Text></Pressable>)}
      </View>
      <TextInput value={message} onChangeText={setMessage} maxLength={3000} multiline placeholder="Sorunu veya fikrini anlat…" placeholderTextColor={colors.muted} style={{ minHeight: 150, marginTop: 14, padding: 13, borderRadius: 12, backgroundColor: colors.background, color: colors.text, textAlignVertical: "top" }} />
      <Text style={{ color: colors.muted, fontSize: 12, marginVertical: 8 }}>{message.length}/3000 · Geri bildirim hesabınla ilişkilendirilir. Hassas bilgi ekleme.</Text>
      <NetworkButton label="Geri bildirimi gönder" onPress={() => void submit()} loading={busy} disabled={message.trim().length < 10} />
    </NetworkCard>
    {mine.length ? <View style={{ marginTop: 18 }}>
      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginBottom: 8 }}>Gönderdiklerim</Text>
      {mine.map((item) => <NetworkCard key={item.id} style={{ marginBottom: 8 }}>
        <Text style={{ color: colors.text, fontWeight: "800" }}>#{item.id} · {CATEGORIES.find(([value]) => value === item.category)?.[1]} · {item.status === "open" ? "Alındı" : item.status === "reviewing" ? "İnceleniyor" : "Çözüldü"}</Text>
        <Text style={{ color: colors.muted, marginTop: 5 }}>{item.message}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>{new Date(item.createdAt).toLocaleString("tr-TR")}</Text>
      </NetworkCard>)}
    </View> : null}
    {user?.role === "owner" ? <NetworkButton label="Docka · beta geri bildirim merkezi" kind="secondary" onPress={() => router.push("/admin/beta-feedback" as never)} style={{ marginTop: 12 }} /> : null}
  </NetworkScreen>;
}
