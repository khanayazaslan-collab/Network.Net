import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Text } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  getNetworkApiBaseUrl,
  saveCustomApiBaseUrl,
} from "@/lib/network-api";
import { clearNetworkToken } from "@/lib/network-auth-storage";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";

export default function ServerConnectionScreen() {
  const router = useRouter();
  const { refresh, setUser } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getNetworkApiBaseUrl()
      .then(setUrl)
      .catch(() => undefined);
  }, []);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!url.trim()) throw new Error("Kalıcı HTTPS sunucu adresi gerekli.");
      await saveCustomApiBaseUrl(url);
      await clearNetworkToken();
      setUser(null);
      await refresh();
      router.replace("/auth/login");
    } catch (cause) {
      setError(apiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell
      title="Sunucuya bağlan."
      subtitle="Bu ayara giriş yapmadan da ulaşabilirsin. Uygulamanın kalıcı sunucu adresini kullan."
    >
      <NetworkInlineMessage message={error} />
      <NetworkField
        label="Kalıcı HTTPS sunucu adresi"
        value={url}
        onChangeText={setUrl}
        placeholder="https://..."
        keyboardType="url"
        autoCapitalize="none"
      />
      <Text style={{ color: colors.muted, lineHeight: 21, marginBottom: 16 }}>
        Adres uygulama sahibinin yayımladığı sunucuya ait olmalı. Telefonun
        localhost adresini veya geçici önizleme bağlantısını kullanma. Adres
        değiştiğinde güvenliğin için mevcut oturum kapatılır.
      </Text>
      <NetworkButton
        label="Kaydet ve girişe dön"
        onPress={save}
        loading={busy}
      />
      <NetworkButton
        label="Girişe dön"
        kind="quiet"
        onPress={() => router.replace("/auth/login")}
      />
    </AuthShell>
  );
}
