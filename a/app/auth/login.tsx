import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { AuthShell } from "@/components/network/AuthShell";
import {
  NetworkButton,
  NetworkField,
  NetworkInlineMessage,
} from "@/components/network/NetworkUI";
import { NetworkStatusCard } from "@/components/network/NetworkStatusCard";
import { apiErrorMessage } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { authState, signIn } = useNetworkAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (authState === "authenticated") router.replace("/(tabs)");
  }, [authState, router]);
  const submit = async () => {
    setError(null);
    if (!email.trim() || !password)
      return setError("E-posta/kullanıcı adı ve parola gerekli.");
    setLoading(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Giriş yapılamadı."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthShell
      title="İçeriye davetle gir."
      subtitle="NETWORK, tanıdıklarınla sakin ve kapalı bir akış paylaşmak için tasarlandı."
    >
      <NetworkStatusCard />
      <NetworkInlineMessage message={error} />
      <NetworkField
        label="E-posta veya kullanıcı adı"
        value={email}
        onChangeText={setEmail}
        placeholder="sen@ornek.com veya Docka"
        keyboardType="default"
        textContentType="username"
        autoComplete="username"
      />
      <NetworkField
        label="Parola"
        value={password}
        onChangeText={setPassword}
        placeholder="Parolan"
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        onSubmitEditing={submit}
        returnKeyType="go"
      />
      <NetworkButton
        label="Giriş yap"
        onPress={submit}
        loading={loading}
        style={{ marginTop: 2 }}
      />
      <View style={{ alignItems: "center", gap: 2, marginTop: 14 }}>
        <Link href="/install" asChild>
          <Text
            style={{
              color: colors.accent,
              fontWeight: "800",
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            NETWORK'ı ana ekranıma yükle
          </Text>
        </Link>
        <Link href="/auth/server" asChild>
          <Text
            style={{
              color: colors.accent,
              fontWeight: "700",
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            Sunucu bağlantısını ayarla
          </Text>
        </Link>
        <Link href="/auth/forgot" asChild>
          <Text
            style={{
              color: colors.accent,
              fontWeight: "700",
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            Parolamı yenile
          </Text>
        </Link>
        <Link href="/auth/register" asChild>
          <Text
            style={{
              color: colors.accent,
              fontWeight: "700",
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            Davet kodum var, kayıt olacağım
          </Text>
        </Link>
        <Link href="/auth/setup" asChild>
          <Text
            style={{
              color: colors.muted,
              fontSize: 13,
              minHeight: 44,
              paddingTop: 10,
            }}
          >
            İlk yönetici kurulumu
          </Text>
        </Link>
      </View>
    </AuthShell>
  );
}
