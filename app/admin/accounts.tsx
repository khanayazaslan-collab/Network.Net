import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { NetworkButton, NetworkCard, NetworkConfirm, NetworkField, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { apiErrorMessage, getAccountModerationActions, moderateAccount, searchAdminAccounts } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { canStaff } from "@/lib/network-staff";
import { safeBack } from "@/lib/safe-back";

type Account = Awaited<ReturnType<typeof searchAdminAccounts>>["accounts"][number];
type ModerationAction = "freeze" | "ban" | "restore";

export default function AdminAccountsScreen() {
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [query, setQuery] = useState("");
  const [reason, setReason] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [actions, setActions] = useState<Awaited<ReturnType<typeof getAccountModerationActions>>["actions"]>([]);
  const [target, setTarget] = useState<Account | null>(null);
  const [actionChoice, setActionChoice] = useState<ModerationAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const canModerateAccounts = canStaff(user, "accounts.moderate");
  const load = useCallback(async () => {
    if (query.trim().length < 2) { setAccounts([]); return; }
    setLoading(true); setError(null);
    try { setAccounts((await searchAdminAccounts(query.trim())).accounts); }
    catch (cause) { setError(apiErrorMessage(cause, "Üye araması yapılamadı.")); }
    finally { setLoading(false); }
  }, [query]);
  useFocusEffect(useCallback(() => {
    if (canModerateAccounts) void getAccountModerationActions().then((result) => setActions(result.actions)).catch(() => undefined);
  }, [canModerateAccounts]));
  const apply = async () => {
    if (!target || !actionChoice || reason.trim().length < 5) return;
    setBusy(true); setError(null);
    try {
      await moderateAccount(target.id, actionChoice, reason.trim());
      setTarget(null); setActionChoice(null); setReason("");
      await load();
      setActions((await getAccountModerationActions()).actions);
    } catch (cause) { setError(apiErrorMessage(cause, "Hesap işlemi uygulanamadı.")); }
    finally { setBusy(false); }
  };
  if (!canModerateAccounts) return <NetworkScreen scroll><NetworkHeader title="Erişim yok" onBack={() => safeBack(router)} /><Text style={{ color: colors.muted }}>Bu alan, hesap moderasyonu yetkisi olan yönetici ve moderatörlere açıktır.</Text></NetworkScreen>;
  const actionLabel = (action: string) => action === "ban" ? "Banlandı" : action === "freeze" || action === "suspend" ? "Donduruldu" : "Yeniden etkinleştirildi";
  return <NetworkScreen scroll>
    <NetworkHeader title="Hesap yönetimi" subtitle="Bir hesaba dokunup o hesaba ait işlemleri aç" onBack={() => safeBack(router)} />
    <NetworkInlineMessage message={error} />
    <NetworkCard>
      <NetworkField label="Üye adı veya kullanıcı adı" value={query} onChangeText={setQuery} maxLength={80} onSubmitEditing={() => void load()} returnKeyType="search" />
      <NetworkButton label="Üye ara" icon="search" onPress={() => void load()} loading={loading} disabled={query.trim().length < 2} />
    </NetworkCard>
    {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 18 }} /> : accounts.length ? accounts.map((account) => <NetworkCard key={account.id} style={{ marginTop: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${account.displayName} hesap işlemlerini aç`} onPress={() => { setTarget(target?.id === account.id ? null : account); setReason(""); setActionChoice(null); }} style={{ minHeight: 50, justifyContent: "center" }}>
        <Text style={{ color: colors.text, fontWeight: "800" }}>{account.displayName}{account.username ? ` · @${account.username}` : ""}</Text>
        <Text style={{ color: colors.muted, marginTop: 4 }}>#{account.id} · {account.role}{account.disabled ? " · Dondurulmuş / banlı" : " · Aktif"} · {target?.id === account.id ? "Paneli kapat" : "İşlemleri aç"}</Text>
      </Pressable>
      {target?.id === account.id ? <View style={{ marginTop: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background }}>
        <Text style={{ color: colors.text, fontWeight: "900", marginBottom: 8 }}>{account.displayName} · hesap işlemleri</Text>
        <NetworkField label="İşlem gerekçesi (en az 5 karakter)" value={reason} onChangeText={setReason} maxLength={500} multiline />
        {account.disabled ? <NetworkButton label="Hesabı yeniden etkinleştir" icon="lock-open" kind="secondary" onPress={() => setActionChoice("restore")} disabled={reason.trim().length < 5} /> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <NetworkButton label="Hesabı dondur" icon="pause-circle-outline" kind="secondary" onPress={() => setActionChoice("freeze")} disabled={reason.trim().length < 5} />
          <NetworkButton label="Kalıcı ban uygula" icon="block" kind="danger" onPress={() => setActionChoice("ban")} disabled={reason.trim().length < 5} />
        </View>}
      </View> : null}
    </NetworkCard>) : query.trim().length >= 2 && !loading ? <Text style={{ color: colors.muted, marginTop: 14 }}>Eşleşen hesap yok.</Text> : null}
    <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900", marginTop: 22, marginBottom: 8 }}>Son hesap işlemleri</Text>
    {!actions.length ? <Text style={{ color: colors.muted }}>Henüz hesap işlemi yok.</Text> : actions.slice(0, 20).map((action) => <NetworkCard key={action.id} style={{ marginBottom: 8 }}><Text style={{ color: colors.text, fontWeight: "800" }}>{actionLabel(action.action)} · {action.targetName}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>{action.reason} · {action.actorName ?? "Yönetici"} · {new Date(action.createdAt).toLocaleString("tr-TR")}</Text></NetworkCard>)}
    <NetworkConfirm visible={actionChoice !== null} title={actionChoice === "ban" ? "Hesaba kalıcı ban uygulansın mı?" : actionChoice === "freeze" ? "Hesap dondurulsun mu?" : "Hesap yeniden etkinleştirilsin mi?"} body={`${target?.displayName ?? "Üye"} · Gerekçe: ${reason.trim() || "Gerekçe girilmedi"}. İşlem mevcut oturumları kapatır.`} confirmLabel={actionChoice === "ban" ? "Banla" : actionChoice === "freeze" ? "Dondur" : "Etkinleştir"} danger={actionChoice !== "restore"} onCancel={() => setActionChoice(null)} onConfirm={() => void apply()} />
  </NetworkScreen>;
}
