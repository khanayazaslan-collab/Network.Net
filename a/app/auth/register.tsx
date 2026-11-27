import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import { NetworkStatusCard } from "@/components/network/NetworkStatusCard";
import { PasswordHint } from "@/components/network/PasswordHint";
import {
  apiErrorMessage,
  parseNetworkToken,
  register,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useIncomingNetworkToken } from "@/lib/network-links";
import { useNetworkAuth } from "@/lib/network-auth";

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const params = useLocalSearchParams<{
    token?: string;
    inviteToken?: string;
  }>();
  const { status } = useNetworkAuth();
  const initialToken = useMemo(
    () => parseNetworkToken(params.inviteToken ?? params.token),
    [params.inviteToken, params.token],
  );
  const [inviteToken, setInviteToken] = useState(initialToken ?? "");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useIncomingNetworkToken((incoming) => setInviteToken(incoming));
  const submit = async () => {
    setError(null);
    setSuccess(null);
    if (!inviteToken.trim() || !email.trim() || !displayName.trim())
      return setError("Davet kodu, e-posta ve görünen ad gerekli.");
    if (password.length < 12 || password.length > 256)
      return setError("Parola 12–256 karakter olmalı.");
    if (password !== confirm) return setError("Parola tekrarı eşleşmiyor.");
    setLoading(true);
    try {
      const result = await register({
        inviteToken: inviteToken.trim(),
        email: email.trim().toLowerCase(),
        displayName: displayName.trim(),
        password,
      });
      setSuccess(
        result.message ||
          "Kayıt alındı. E-posta adresini doğruladıktan sonra giriş yapabilirsin.",
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "Kayıt oluşturulamadı."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="Davet kodunu kullan."
      subtitle="Kayıt kapalıdır; yalnızca yönetici davetiyle ve e-posta doğrulamasıyla ilerler."
    >
      <NetworkStatusCard />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={success} kind="success" />
      <NetworkField
        label="Davet kodu veya tam davet bağlantısı"
        value={inviteToken}
        onChangeText={(value) =>
          setInviteToken(parseNetworkToken(value) ?? value)
        }
        placeholder="Davet bağlantısını yapıştır"
        autoCapitalize="none"
      />
      <NetworkField
        label="Görünen ad"
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Adın"
        autoCapitalize="words"
        textContentType="name"
        autoComplete="name"
      />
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
        label="Parola"
        value={password}
        onChangeText={setPassword}
        placeholder="En az 12 karakter"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
      />
      <PasswordHint />
      <NetworkField
        label="Parola tekrarı"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Parolayı tekrar yaz"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
      />
      <NetworkButton
        label="Kayıt ol"
        onPress={submit}
        loading={loading}
        disabled={status?.mailReady === false}
      />
      <View style={{ alignItems: "center", marginTop: 10 }}>
        <Link href="/auth/verify" asChild>
          <Text
            style={{
              color: colors.accent,
              fontWeight: "700",
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            Doğrulama kodum/bağlantım var
          </Text>
        </Link>
        <Link href="/auth/login" asChild>
          <Text style={{ color: colors.muted, minHeight: 44, paddingTop: 10 }}>
            Zaten hesabım var
          </Text>
        </Link>
      </View>
      {success ? (
        <NetworkButton
          label="Giriş sayfasına dön"
          kind="secondary"
          onPress={() => router.replace("/auth/login")}
          style={{ marginTop: 8 }}
        />
      ) : null}
    </AuthShell>
  );
}
