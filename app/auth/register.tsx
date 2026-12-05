import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { CaptchaChallenge } from "@/components/network/CaptchaChallenge";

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
  const [captchaToken, setCaptchaToken] = useState("");
  const onCaptchaToken = useCallback((token: string) => setCaptchaToken(token), []);
  const captchaConfigured = Boolean(process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  useIncomingNetworkToken((incoming) => setInviteToken(incoming));
  const submit = async () => {
    setError(null);
    setSuccess(null);
    if (!email.trim() || !displayName.trim())
      return setError("E-posta ve görünen ad gerekli.");
    if (password.length < 12 || password.length > 256)
      return setError("Parola 12–256 karakter olmalı.");
    if (password !== confirm) return setError("Parola tekrarı eşleşmiyor.");
    setLoading(true);
    try {
      const result = await register({
        ...(inviteToken.trim() ? { inviteToken: inviteToken.trim() } : {}),
        ...(captchaToken ? { captchaToken } : {}),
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
      title="Hesabını oluştur."
      subtitle="Ücretsiz hesap aç, parolanı belirle ve e-posta adresini doğrulayarak NETWORK'e katıl."
    >
      <NetworkStatusCard />
      {status?.captchaRequired && !status.captchaReady ? (
        <NetworkInlineMessage message="Güvenli kayıt için CAPTCHA yapılandırması gerekiyor. Site yöneticisine başvur." />
      ) : null}
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={success} kind="success" />
      <NetworkField
        label="Davet kodu (isteğe bağlı)"
        value={inviteToken}
        onChangeText={(value) =>
          setInviteToken(parseNetworkToken(value) ?? value)
        }
        placeholder="Varsa davet bağlantısını yapıştır"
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
      <CaptchaChallenge onToken={onCaptchaToken} />
      <NetworkButton
        label="Kayıt ol"
        onPress={submit}
        loading={loading}
        disabled={status?.mailReady === false || (status?.captchaRequired === true && !status.captchaReady) || (captchaConfigured && !captchaToken)}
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
          label="E-posta doğrulama kodunu gir"
          kind="secondary"
          onPress={() =>
            router.push({
              pathname: "/auth/verify",
              params: { email: email.trim().toLowerCase() },
            })
          }
          style={{ marginTop: 8 }}
        />
      ) : null}
    </AuthShell>
  );
}
