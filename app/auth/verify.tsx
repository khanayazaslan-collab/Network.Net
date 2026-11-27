import { Link, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  parseNetworkToken,
  resendVerification,
  verifyEmail,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useIncomingNetworkToken } from "@/lib/network-links";
import { useNetworkAuth } from "@/lib/network-auth";

export default function VerifyScreen() {
  const { colors } = useNetworkTheme();
  const { status } = useNetworkAuth();
  const params = useLocalSearchParams<{
    token?: string;
    emailToken?: string;
    verify?: string;
  }>();
  const [token, setToken] = useState(
    useMemo(
      () =>
        parseNetworkToken(params.token ?? params.emailToken ?? params.verify) ??
        "",
      [params.token, params.emailToken, params.verify],
    ),
  );
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useIncomingNetworkToken((incoming) => setToken(incoming));
  const submit = async () => {
    setError(null);
    setMessage(null);
    const parsed = parseNetworkToken(token);
    if (!parsed) return setError("Doğrulama kodu veya tam bağlantı gerekli.");
    setLoading(true);
    try {
      const result = await verifyEmail(parsed);
      setMessage(
        result.message || "E-posta doğrulandı. Şimdi giriş yapabilirsin.",
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "E-posta doğrulanamadı."));
    } finally {
      setLoading(false);
    }
  };
  const resend = async () => {
    setError(null);
    setMessage(null);
    if (!email.trim())
      return setError(
        "Doğrulama bağlantısını yeniden göndermek için e-posta gerekli.",
      );
    setLoading(true);
    try {
      const result = await resendVerification(email.trim().toLowerCase());
      setMessage(result.message || "İstek alındı.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Bağlantı yeniden gönderilemedi."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="E-postanı doğrula."
      subtitle="Gelen kutundaki bağlantıyı açabilir veya kodu/tam bağlantıyı buraya yapıştırabilirsin."
    >
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={message} kind="success" />
      <NetworkField
        label="Doğrulama kodu veya tam bağlantı"
        value={token}
        onChangeText={setToken}
        placeholder="Bağlantıyı yapıştır"
        autoCapitalize="none"
      />
      <NetworkButton
        label="E-postayı doğrula"
        onPress={submit}
        loading={loading}
      />
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.border,
          marginTop: 22,
          paddingTop: 18,
        }}
      >
        <Text
          style={{
            color: colors.text,
            fontFamily: "serif",
            fontSize: 20,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          Bağlantı gelmedi mi?
        </Text>
        <NetworkField
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          placeholder="sen@ornek.com"
          keyboardType="email-address"
        />
        <NetworkButton
          label="Bağlantıyı yeniden gönder"
          kind="secondary"
          onPress={resend}
          loading={loading}
          disabled={status?.mailReady === false}
        />
      </View>
      <Link href="/auth/login" asChild>
        <Text
          style={{
            alignSelf: "center",
            color: colors.accent,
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
