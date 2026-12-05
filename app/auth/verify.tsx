import { Link, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  resendVerification,
  verifyEmail,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useNetworkAuth } from "@/lib/network-auth";

export default function VerifyScreen() {
  const { colors } = useNetworkTheme();
  const { status } = useNetworkAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(
    typeof params.email === "string" ? params.email : "",
  );
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setMessage(null);
    if (!email.trim()) return setError("E-posta adresin gerekli.");
    if (!/^\d{6}$/.test(code))
      return setError("E-postana gönderilen 6 haneli kodu gir.");
    setLoading(true);
    try {
      const result = await verifyEmail(email.trim().toLowerCase(), code);
      setMessage(result.message || "E-posta doğrulandı. Şimdi giriş yapabilirsin.");
      setCode("");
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
      return setError("Yeni doğrulama kodu göndermek için e-posta gerekli.");
    setLoading(true);
    try {
      const result = await resendVerification(email.trim().toLowerCase());
      setMessage(result.message || "E-postanı yeni kod için kontrol et.");
      setCode("");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Kod yeniden gönderilemedi."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="E-postanı doğrula."
      subtitle="E-postana gönderilen 6 haneli kodu web sitesinde veya uygulamada gir. Kod 10 dakika geçerlidir."
    >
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
      <NetworkField
        label="6 haneli doğrulama kodu"
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
        placeholder="000000"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        onSubmitEditing={submit}
        returnKeyType="go"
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
          Kod gelmedi mi?
        </Text>
        <NetworkButton
          label="Yeni kod gönder"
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
