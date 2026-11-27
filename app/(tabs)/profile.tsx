import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View, Platform } from "react-native";
import { canStaff } from "@/lib/network-staff";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { DesignBlocks } from "@/components/design/DesignBlocks";
import {
  NetworkButton,
  NetworkCard,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ProfileHero } from "@/components/network/ProfileHero";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
export default function ProfileScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user, signOut } = useNetworkAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  const logout = async () => {
    setError(null);
    setLoading(true);
    try {
      await signOut();
      router.replace("/auth/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Çıkış yapılamadı.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader
        title="Profil"
        subtitle="Hesabın ve görünürlük tercihlerin"
      />
      <DesignBlocks page="profile" slot="top" />
      <DesignPageBody page="profile">
        <ProfileHero
          user={user}
          hint={
            user.premiumUnlimited
              ? "Sahip hesabı · premium erişim tanımı sınırsız"
              : undefined
          }
          actions={
            <NetworkButton
              label="Profili düzenle"
              kind="secondary"
              onPress={() => router.push("/profile/edit")}
              icon="edit"
            />
          }
        />
        <NetworkInlineMessage message={error} />
        <NetworkButton
          label="Ayarlar ve gizlilik"
          kind="secondary"
          onPress={() => router.push("/profile/settings")}
          style={{ marginTop: 8 }}
        />
        <NetworkButton
          label="Engellenen üyeler"
          kind="quiet"
          onPress={() => router.push("/profile/blocked")}
          style={{ marginTop: 4 }}
        />
        {user.role !== "member" ? (
          <NetworkCard
            style={{ marginTop: 12, backgroundColor: colors.elevated }}
          >
            <Text
              style={{
                color: colors.text,
                fontWeight: "800",
                marginBottom: 10,
              }}
            >
              {user.role === "owner"
                ? "Kurucu / uygulama sahibi araçları"
                : "Yönetici araçları"}
            </Text>
            {canStaff(user, "invites.manage") ? (
              <NetworkButton
                label="Davetler"
                kind="secondary"
                onPress={() => router.push("/admin/invites")}
              />
            ) : null}
            {canStaff(user, "content.moderate") ? (
              <NetworkButton
                label="Bildirimler"
                kind="quiet"
                onPress={() => router.push("/admin/reports")}
                style={{ marginTop: 4 }}
              />
            ) : null}
            {Platform.OS === "web" && canStaff(user, "design.edit") ? (
              <NetworkButton
                label="Görsel düzenleyici"
                kind="secondary"
                icon="palette"
                onPress={() => router.push("/admin/design" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {Platform.OS === "web" && user.role === "owner" ? (
              <NetworkButton
                label="Moderatör ekle / Ekip yönetimi"
                kind="quiet"
                icon="person-add"
                onPress={() => router.push("/admin/moderators" as never)}
                style={{ marginTop: 8 }}
              />
            ) : null}
          </NetworkCard>
        ) : null}
        <NetworkButton
          label="Çıkış yap"
          kind="danger"
          onPress={logout}
          loading={loading}
          style={{ marginTop: 18 }}
        />
      </DesignPageBody>
      <DesignBlocks page="profile" slot="bottom" />
      <Link href="/auth/login" asChild>
        <Text
          style={{
            color: colors.muted,
            fontSize: 12,
            textAlign: "center",
            marginTop: 16,
          }}
        >
          Oturum sorununda giriş ekranına dön
        </Text>
      </Link>
    </NetworkScreen>
  );
}
