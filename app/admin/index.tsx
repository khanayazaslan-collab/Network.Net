import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { apiErrorMessage, getAdminSystemStatus } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function OwnerDashboard() {
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [system, setSystem] = useState<Awaited<ReturnType<typeof getAdminSystemStatus>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(null); try { setSystem(await getAdminSystemStatus()); } catch (cause) { setError(apiErrorMessage(cause, "Sistem durumu alınamadı.")); } finally { setLoading(false); } }, []);
  useFocusEffect(useCallback(() => { if (user?.role === "owner") void load(); }, [user?.role, load]));
  if (user?.role !== "owner") return <NetworkScreen scroll><NetworkHeader title="Erişim yok" onBack={() => safeBack(router)} /><Text style={{ color: colors.muted }}>Bu panel yalnızca Docka hesabına açıktır.</Text></NetworkScreen>;
  return <NetworkScreen scroll>
    <NetworkHeader title="Docka · yönetim merkezi" subtitle="Açık beta 1.1.2" onBack={() => safeBack(router)} />
    <Text style={{ color: colors.muted, lineHeight: 21, marginBottom: 14 }}>Geri bildirimleri ve moderasyon kuyruğunu buradan yönet.</Text>
    <NetworkInlineMessage message={error} />
    <NetworkCard style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Text style={{ color: colors.text, fontSize: 17, fontWeight: "900" }}>Sistem durumu</Text><NetworkButton label="Yenile" kind="quiet" onPress={() => void load()} /></View>
      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 10 }} /> : system ? <>
        <Text style={{ color: colors.success, marginTop: 5, fontWeight: "800" }}>API ve veritabanı bağlı · {system.version}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {[["Aktif hesap", system.activeAccounts], ["Gönderi", system.posts], ["Kulüp", system.clubs], ["Açık şikâyet", system.openReports], ["Bekleyen geri bildirim", system.pendingFeedback]].map(([label, value]) => <View key={String(label)} style={{ minWidth: "30%", padding: 10, borderRadius: 10, backgroundColor: colors.background }}><Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text><Text style={{ color: colors.text, fontSize: 20, fontWeight: "900" }}>{value}</Text></View>)}
        </View>
        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>Son kontrol: {new Date(system.checkedAt).toLocaleString("tr-TR")}</Text>
      </> : <Text style={{ color: colors.muted, marginTop: 6 }}>Henüz durum verisi yok.</Text>}
    </NetworkCard>
    <NetworkButton label="Beta geri bildirimleri" icon="rate-review" onPress={() => router.push("/admin/beta-feedback" as never)} />
    <NetworkButton label="Hesap yönetimi" icon="manage-accounts" kind="secondary" onPress={() => router.push("/admin/accounts" as never)} style={{ marginTop: 8 }} />
    <NetworkButton label="Şikâyetler ve içerik bildirimi" icon="report" kind="secondary" onPress={() => router.push("/admin/reports" as never)} style={{ marginTop: 8 }} />
    <NetworkButton label="Moderatör ekibi" icon="group" kind="secondary" onPress={() => router.push("/admin/moderators" as never)} style={{ marginTop: 8 }} />
    <NetworkButton label="Davet kodları" icon="person-add" kind="secondary" onPress={() => router.push("/admin/invites" as never)} style={{ marginTop: 8 }} />
    <NetworkButton label="Android sürüm bildirimi" icon="system-update" kind="secondary" onPress={() => router.push("/admin/updates" as never)} style={{ marginTop: 8 }} />
    <NetworkButton label="Site tasarımı" icon="palette" kind="quiet" onPress={() => router.push("/admin/design" as never)} style={{ marginTop: 8 }} />
  </NetworkScreen>;
}
