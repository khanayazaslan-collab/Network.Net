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
import { apiErrorMessage, forgotPassword } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useNetworkAuth } from "@/lib/network-auth";
export default function ForgotScreen() {
  const { colors } = useNetworkTheme();
  const { status } = useNetworkAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setError(null);
    setMessage(null);
    if (!email.trim()) return setError("E-posta gerekli.");
    setLoading(true);
    try {
      const result = await forgotPassword(email.trim().toLowerCase());
      setMessage(result.message || "İstek alındı. E-postanı kontrol et.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Parola yenileme isteği gönderilemedi."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="Parolanı yenile."
      subtitle="E-posta adresini yaz. Sunucu, hesabın için güvenli bir yenileme bağlantısı gönderecek."
    >
      <NetworkStatusCard />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={message} kind="success" />
      <NetworkField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        placeholder="sen@ornek.com"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
      />
      <NetworkButton
        label="Yenileme bağlantısı gönder"
        onPress={submit}
        loading={loading}
        disabled={status?.mailReady === false}
      />
      <Link href="/auth/reset" asChild>
        <Text
          style={{
            color: colors.accent,
            alignSelf: "center",
            fontWeight: "700",
            minHeight: 44,
            paddingTop: 16,
          }}
        >
          Kodum veya bağlantım var
        </Text>
      </Link>
    </AuthShell>
  );
}
