import { Link, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Text } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import { PasswordHint } from "@/components/network/PasswordHint";
import {
  apiErrorMessage,
  parseNetworkToken,
  resetPassword,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useIncomingNetworkToken } from "@/lib/network-links";
export default function ResetScreen() {
  const { colors } = useNetworkTheme();
  const params = useLocalSearchParams<{
    token?: string;
    resetToken?: string;
    reset?: string;
  }>();
  const [token, setToken] = useState(
    useMemo(
      () =>
        parseNetworkToken(params.token ?? params.resetToken ?? params.reset) ??
        "",
      [params.token, params.resetToken, params.reset],
    ),
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useIncomingNetworkToken((incoming) => setToken(incoming));
  const submit = async () => {
    setError(null);
    setMessage(null);
    const parsed = parseNetworkToken(token);
    if (!parsed) return setError("Yenileme kodu veya tam bağlantı gerekli.");
    if (password.length < 12 || password.length > 256)
      return setError("Parola 12–256 karakter olmalı.");
    if (password !== confirm) return setError("Parola tekrarı eşleşmiyor.");
    setLoading(true);
    try {
      const result = await resetPassword(parsed, password);
      setMessage(
        result.message || "Parolan yenilendi. Şimdi giriş yapabilirsin.",
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "Parola yenilenemedi."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="Yeni parola belirle."
      subtitle="E-postadaki kodu veya tam bağlantıyı kullan. Yeni parola bu cihazda saklanmaz."
    >
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={message} kind="success" />
      <NetworkField
        label="Yenileme kodu veya tam bağlantı"
        value={token}
        onChangeText={setToken}
        placeholder="Bağlantıyı yapıştır"
      />
      <NetworkField
        label="Yeni parola"
        value={password}
        onChangeText={setPassword}
        placeholder="En az 12 karakter"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
      />
      <PasswordHint />
      <NetworkField
        label="Yeni parola tekrarı"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Parolayı tekrar yaz"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
      />
      <NetworkButton
        label="Parolayı yenile"
        onPress={submit}
        loading={loading}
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
