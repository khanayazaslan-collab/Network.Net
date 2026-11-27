import { Link } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import { NetworkStatusCard } from "@/components/network/NetworkStatusCard";
import { PasswordHint } from "@/components/network/PasswordHint";
import { apiErrorMessage, setup } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
export default function SetupScreen() {
  const { colors } = useNetworkTheme();
  const { status } = useNetworkAuth();
  const [setupKey, setSetupKey] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setError(null);
    setMessage(null);
    if (!setupKey.trim() || !email.trim() || !displayName.trim())
      return setError("Kurulum anahtarı, e-posta ve görünen ad gerekli.");
    if (password.length < 12 || password.length > 256)
      return setError("Parola 12–256 karakter olmalı.");
    setLoading(true);
    try {
      const result = await setup({
        setupKey: setupKey.trim(),
        email: email.trim().toLowerCase(),
        displayName: displayName.trim(),
        password,
      });
      setMessage(
        result.message ||
          "Kurulum isteği alındı. E-posta doğrulamasından sonra yönetici hesabı etkinleşir.",
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "İlk yönetici kurulamadı."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="İlk yöneticiyi güvenle kur."
      subtitle="Bu akış yalnızca sahibin korumalı, tek kullanımlık kurulum anahtarıyla çalışır. İlk ziyaretçi otomatik yönetici yapılmaz."
    >
      <NetworkStatusCard />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={message} kind="success" />
      {status && !status.mailReady ? (
        <Text
          style={{ color: colors.warning, lineHeight: 20, marginBottom: 14 }}
        >
          Bu sunucuda SMTP yapılandırması görünmüyor. Kurulum isteği otomatik
          oturum açmaz; e-posta gönderimi hazır olmadan doğrulama tamamlanamaz.
        </Text>
      ) : null}
      <NetworkField
        label="Sahip kurulum anahtarı"
        value={setupKey}
        onChangeText={setSetupKey}
        placeholder="Korumalı anahtar"
        secureTextEntry
        autoCapitalize="none"
      />
      <NetworkField
        label="Görünen ad"
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Yönetici adı"
        autoCapitalize="words"
      />
      <NetworkField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        placeholder="owner@ornek.com"
        keyboardType="email-address"
      />
      <NetworkField
        label="Parola"
        value={password}
        onChangeText={setPassword}
        placeholder="En az 12 karakter"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
      />
      <PasswordHint />
      <NetworkButton
        label="Kurulum isteği gönder"
        onPress={submit}
        loading={loading}
        disabled={status?.mailReady === false}
      />
      <Link href="/auth/login" asChild>
        <Text
          style={{
            color: colors.accent,
            alignSelf: "center",
            fontWeight: "700",
            minHeight: 44,
            paddingTop: 16,
          }}
        >
          Girişe dön
        </Text>
      </Link>
    </AuthShell>
  );
}
