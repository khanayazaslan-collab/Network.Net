import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  NetworkButton,
  NetworkCard,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
  NetworkSwitchRow,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  changePassword,
  getNetworkApiBaseUrl,
  patchMe,
  saveCustomApiBaseUrl,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme, type NetworkColorScheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import {
  enablePushNotifications,
  getNotificationPreferences,
  getPushSoundEnabled,
  setNotificationPreferences as saveNotificationPreferences,
  setPushSoundEnabled,
} from "@/lib/network-push";
export default function SettingsScreen() {
  const router = useRouter();
  const { colors, scheme, setScheme } = useNetworkTheme();
  const { user, setUser, status, refresh } = useNetworkAuth();
  const [profileVisibility, setProfileVisibility] = useState(
    user?.profileVisibility === "public",
  );
  const [messagePrivacy, setMessagePrivacy] = useState(
    user?.messagePrivacy === "members",
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [apiBase, setApiBase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [apiSaving, setApiSaving] = useState(false);
  const [notificationSound, setNotificationSound] = useState(false);
  const [notificationPreferences, setNotificationPreferencesState] = useState<Awaited<ReturnType<typeof getNotificationPreferences>> | null>(null);
  const [quietStart, setQuietStart] = useState("");
  const [quietEnd, setQuietEnd] = useState("");
  useEffect(() => {
    getNetworkApiBaseUrl()
      .then(setApiBase)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    Promise.all([getPushSoundEnabled(), getNotificationPreferences()]).then(([sound, preferences]) => {
      setNotificationSound(sound); setNotificationPreferencesState(preferences); setQuietStart(preferences.quietStart ?? ""); setQuietEnd(preferences.quietEnd ?? "");
    }).catch(() => undefined);
  }, []);
  const turnOnNotifications = async () => {
    setError(null);
    try {
      await enablePushNotifications();
      setNotice("Uygulama bildirimleri etkinleştirildi.");
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(code === "push_permission_denied"
        ? "Bildirim izni verilmedi. Cihaz ayarlarından NETWORK bildirimlerini açabilirsin."
        : code === "push_project_not_configured"
          ? "Uygulama bildirim ayarı henüz tamamlanmadı."
          : "Bildirimler açılmadı. FCM/APNs ayarlarını ve internet bağlantısını kontrol et.");
    }
  };
  const changeNotificationPreference = async (field: "enabled" | "sounds", kind: string, value: boolean) => {
    if (!notificationPreferences) return;
    const next = { ...notificationPreferences, [field]: { ...notificationPreferences[field], [kind]: value } };
    setNotificationPreferencesState(next);
    try { await saveNotificationPreferences(next); setNotice("Bildirim tercihleri kaydedildi."); }
    catch (cause) { setError(apiErrorMessage(cause, "Bildirim tercihi kaydedilemedi.")); }
  };
  const saveQuietHours = async () => {
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    if ((quietStart && !timePattern.test(quietStart)) || (quietEnd && !timePattern.test(quietEnd)) || Boolean(quietStart) !== Boolean(quietEnd)) {
      setError("Sessiz saat için başlangıç ve bitişi HH:MM biçiminde birlikte gir."); return;
    }
    const next = { ...(notificationPreferences ?? { enabled: {}, sounds: {}, quietStart: null, quietEnd: null }), quietStart: quietStart || null, quietEnd: quietEnd || null };
    setNotificationPreferencesState(next);
    try { await saveNotificationPreferences(next); setNotice(quietStart ? `Sessiz saat ${quietStart}–${quietEnd} olarak kaydedildi.` : "Sessiz saat kapatıldı."); }
    catch (cause) { setError(apiErrorMessage(cause, "Sessiz saat kaydedilemedi.")); }
  };
  const savePrivacy = async () => {
    setError(null);
    setSaving(true);
    try {
      const result = await patchMe({
        profileVisibility: profileVisibility ? "public" : "private",
        messagePrivacy: messagePrivacy ? "members" : "followers",
      });
      setUser(result.user);
      setNotice("Gizlilik tercihleri kaydedildi.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Gizlilik ayarları kaydedilemedi."));
    } finally {
      setSaving(false);
    }
  };
  const chooseTheme = async (next: NetworkColorScheme) => {
    setScheme(next);
    try {
      const result = await patchMe({ theme: next });
      setUser(result.user);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Tema sunucuya kaydedilemedi."));
    }
  };
  const savePassword = async () => {
    setError(null);
    setNotice(null);
    if (newPassword.length < 12 || newPassword.length > 256)
      return setError("Parola 12–256 karakter olmalı.");
    setPasswordSaving(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setNotice(result.message || "Parolan değiştirildi.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Parola değiştirilemedi."));
    } finally {
      setPasswordSaving(false);
    }
  };
  const saveApi = async () => {
    setError(null);
    setNotice(null);
    setApiSaving(true);
    try {
      const normalized = await saveCustomApiBaseUrl(apiBase);
      setApiBase(normalized);
      await refresh();
      setNotice(
        "API adresi kaydedildi. Bu cihaz yalnızca harici HTTPS sunucularına bağlanır.",
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "API adresi kaydedilemedi."));
    } finally {
      setApiSaving(false);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Ayarlar" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={notice} kind="success" />
      <NetworkCard>
        <Text style={{ color: colors.text, fontFamily: "serif", fontSize: 21, fontWeight: "700", marginBottom: 8 }}>
          Bildirimler ve ses
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
          Mesaj, beğeni, yorum ve takip bildirimlerini mobil uygulamada al. Ses tercihi bu cihazda saklanır.
        </Text>
        {Platform.OS === "web" ? null : (
          <NetworkButton label="Uygulama bildirimlerini aç" onPress={() => void turnOnNotifications()} />
        )}
        <NetworkSwitchRow
          label="Bildirim sesleri"
          description="Açık olduğunda beğeni, yorum, bildirim, arama ve oda olaylarında kısa ses/haptik efektleri kullanılır. Varsayılan kapalıdır."
          value={notificationSound}
          onValueChange={(value) => {
            setNotificationSound(value);
            void setPushSoundEnabled(value).catch(() => setError("Ses tercihi kaydedilemedi."));
          }}
        />
        {notificationPreferences ? <>
          <Text style={{ color: colors.text, fontWeight: "800", marginTop: 14, marginBottom: 4 }}>Bildirim türleri</Text>
          {([
            ["message", "Mesajlar"], ["like", "Beğeniler"], ["comment", "Yorumlar"], ["follow", "Takipçiler"], ["call", "Aramalar"], ["update", "Sürüm güncellemeleri"], ["event", "Kulüp etkinlikleri"],
          ] as const).map(([kind, label]) => <View key={kind} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
            <NetworkSwitchRow label={label} value={notificationPreferences.enabled[kind] !== false} onValueChange={(value) => void changeNotificationPreference("enabled", kind, value)} />
            <NetworkSwitchRow label={`${label} sesi`} description="Bildirim sesi anahtarı açıksa ses çalar." value={notificationPreferences.sounds[kind] !== false} onValueChange={(value) => void changeNotificationPreference("sounds", kind, value)} />
          </View>)}
          <Text style={{ color: colors.text, fontWeight: "800", marginTop: 12 }}>Sessiz saatler</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><NetworkField label="Başlangıç (HH:MM)" value={quietStart} onChangeText={setQuietStart} placeholder="22:00" maxLength={5} /></View>
            <View style={{ flex: 1 }}><NetworkField label="Bitiş (HH:MM)" value={quietEnd} onChangeText={setQuietEnd} placeholder="08:00" maxLength={5} /></View>
          </View>
          <NetworkButton label="Sessiz saatleri kaydet" kind="secondary" onPress={() => void saveQuietHours()} />
        </> : null}
        <NetworkButton label="Bildirim geçmişi" kind="secondary" onPress={() => router.push("/notifications")} style={{ marginTop: 8 }} />
      </NetworkCard>
      <NetworkCard>
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 21,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          Tema
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 12 }}>
          Telefonunda korunur; hesabında da tercih olarak saklanır.
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <NetworkButton
            label="Açık"
            kind={scheme === "light" ? "primary" : "secondary"}
            onPress={() => chooseTheme("light")}
          />
          <NetworkButton
            label="Koyu"
            kind={scheme === "dark" ? "primary" : "secondary"}
            onPress={() => chooseTheme("dark")}
          />
        </View>
      </NetworkCard>
      <NetworkCard>
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 21,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          Gizlilik
        </Text>
        <NetworkSwitchRow
          label="Profil üyelerce görülebilir"
          description="Kapalı olduğunda profilin yalnızca izin verilen alanlarda görünür."
          value={profileVisibility}
          onValueChange={setProfileVisibility}
        />
        <NetworkSwitchRow
          label="Üyeler mesaj gönderebilir"
          description="Kapalı olduğunda yalnızca takipçilerin mesaj başlatabilir."
          value={messagePrivacy}
          onValueChange={setMessagePrivacy}
        />
        <NetworkButton
          label="Gizlilik tercihlerini kaydet"
          onPress={savePrivacy}
          loading={saving}
          style={{ marginTop: 10 }}
        />
      </NetworkCard>
      <NetworkCard>
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 21,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          Parola
        </Text>
        <NetworkField
          label="Mevcut parola"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <NetworkField
          label="Yeni parola"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="12–256 karakter"
        />
        <Text
          style={{
            color: colors.muted,
            fontSize: 13,
            lineHeight: 19,
            marginBottom: 10,
          }}
        >
          Parola bu cihazda saklanmaz.
        </Text>
        <NetworkButton
          label="Parolayı değiştir"
          onPress={savePassword}
          loading={passwordSaving}
        />
      </NetworkCard>
      <NetworkCard>
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 21,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          Sunucu bağlantısı
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
          Telefon ve bilgisayar aynı Wi-Fi ağındayken bilgisayarın yerel IPv4
          adresini ve 3000 portunu kullan. Farklı ağlardan erişim için HTTPS
          sunucu gerekir.
        </Text>
        <NetworkField
          label="Sunucu adresi"
          value={apiBase}
          onChangeText={setApiBase}
          placeholder="http://192.168.1.101:3000"
          autoCapitalize="none"
          keyboardType="url"
        />
        <NetworkButton
          label="Sunucu adresini kaydet"
          onPress={saveApi}
          loading={apiSaving}
        />
        <Text
          style={{
            color: colors.muted,
            fontSize: 12,
            lineHeight: 18,
            marginTop: 9,
          }}
        >
          Sunucu: {status ? `sürüm ${status.version}` : "henüz bağlanmadı"}.
          Yerel/Preview adresleri mobilde reddedilir.
        </Text>
      </NetworkCard>
      <NetworkButton
        label="Engellenen üyeler"
        kind="quiet"
        onPress={() => router.push("/profile/blocked")}
      />
    </NetworkScreen>
  );
}
