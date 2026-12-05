import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { NetworkButton, NetworkCard, NetworkField, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { apiErrorMessage, notifyAndroidUpdate } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function AdminUpdatesScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [version, setVersion] = useState("1.0.7");
  const [message, setMessage] = useState("Yeni sürüm hazır. Açıp uygulamayı güncelle.");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy || !/^\d+\.\d+\.\d+$/.test(version.trim())) { setError("Sürüm numarasını 1.0.7 biçiminde yaz."); return; }
    setBusy(true); setError(null); setResult(null);
    try {
      const response = await notifyAndroidUpdate(version.trim(), message.trim());
      setResult(`${response.acceptedPushes}/${response.androidDevices} Android bildirimi push servisine kabul edildi. ${response.notifiedAccounts} uygulama içi bildirim kaydedildi.`);
    } catch (cause) { setError(apiErrorMessage(cause, "Güncelleme bildirimi gönderilemedi.")); }
    finally { setBusy(false); }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Android güncelleme bildirimi" subtitle="Önce EAS production kanalına OTA sürümünü yayınla" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={result} kind="success" />
      <NetworkCard>
        <Text style={{ color: colors.muted, lineHeight: 21, marginBottom: 10 }}>
          Bu işlem Android kullanıcılarına bildirim yollar. Bildirime dokununca uygulama EAS production kanalını kontrol eder, uyumlu güncellemeyi indirir ve yeniden açar. FCM kimlik bilgileri EAS’te yoksa OS push teslim edilmez; uygulama içi bildirim yine saklanır. Android uygulamayı arka planda sessizce yeniden kurmaya izin vermez.
        </Text>
        <NetworkField label="Sürüm" value={version} onChangeText={setVersion} maxLength={20} />
        <NetworkField label="Bildirim metni" value={message} onChangeText={setMessage} maxLength={120} multiline />
        <NetworkButton label="Android kullanıcılarına gönder" onPress={() => void send()} loading={busy} disabled={!version.trim()} />
        {result ? <View style={{ marginTop: 10 }}><Text style={{ color: colors.muted }}>Push servisi bildirimi kabul etmezse FCM credentials ve cihaz token ayarlarını kontrol et.</Text></View> : null}
      </NetworkCard>
    </NetworkScreen>
  );
}
