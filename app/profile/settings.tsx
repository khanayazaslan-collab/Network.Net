import { useEffect, useState } from "react";
import { Text, View } from "react-native";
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
  useEffect(() => {
    getNetworkApiBaseUrl()
      .then(setApiBase)
      .catch(() => undefined);
  }, []);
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
          APK, PC veya Preview adresine bağlanmaz. Henüz yayınlanmamış API yoksa
          aşağıya genel HTTPS adresini kendin ekleyebilirsin.
        </Text>
        <NetworkField
          label="API adresi"
          value={apiBase}
          onChangeText={setApiBase}
          placeholder="https://api.ornek.com"
          autoCapitalize="none"
          keyboardType="url"
        />
        <NetworkButton
          label="HTTPS API adresini kaydet"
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
