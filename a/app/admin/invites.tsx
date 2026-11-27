import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Share, Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  NetworkButton,
  NetworkCard,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { apiErrorMessage, createInvite, getInvites } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function AdminInvitesScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [invites, setInvites] = useState<
    Array<{ id: number; expiresAt: string; usedAt: string | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshInvite, setFreshInvite] = useState<{
    inviteToken: string;
    expiresAt: string;
  } | null>(null);
  const load = useCallback(async () => {
    try {
      setInvites((await getInvites()).invites);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Davetler alınamadı."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
  const create = async () => {
    setError(null);
    setFreshInvite(null);
    setCreating(true);
    try {
      setFreshInvite(await createInvite(7));
      await load();
    } catch (cause) {
      setError(apiErrorMessage(cause, "Davet üretilemedi."));
    } finally {
      setCreating(false);
    }
  };
  const share = async () => {
    if (!freshInvite) return;
    try {
      await Share.share({
        message: `NETWORK tek kullanımlık davet kodu: ${freshInvite.inviteToken}\nKayıt ekranındaki davet kodu alanına yapıştır. Son geçerlilik: ${new Date(freshInvite.expiresAt).toLocaleDateString("tr-TR")}.`,
      });
    } catch (cause) {
      setError(
        apiErrorMessage(
          cause,
          "Paylaşım açılamadı. Kodu seçerek kopyalayabilirsin.",
        ),
      );
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Davetler" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      <Text style={{ color: colors.muted, lineHeight: 21, marginBottom: 14 }}>
        Yeni kod yalnızca bu ekranda bir kez gösterilir; listeden geri alınamaz.
        Sadece davet etmek istediğin kişiye özel kanaldan ilet. E-posta
        gönderimi kurulmadan normal kayıt tamamlanamaz.
      </Text>
      <NetworkButton
        label="7 günlük tek kullanımlık davet üret"
        onPress={create}
        loading={creating}
      />
      {freshInvite ? (
        <NetworkCard style={{ marginTop: 16 }}>
          <Text
            style={{ color: colors.text, fontWeight: "800", marginBottom: 8 }}
          >
            Yeni davet kodu
          </Text>
          <Text
            selectable
            accessibilityLabel="Yeni tek kullanımlık davet kodu"
            style={{ color: colors.accent, fontSize: 15, lineHeight: 24 }}
          >
            {freshInvite.inviteToken}
          </Text>
          <Text style={{ color: colors.muted, marginVertical: 8 }}>
            Son geçerlilik:{" "}
            {new Date(freshInvite.expiresAt).toLocaleString("tr-TR")}
          </Text>
          <NetworkButton
            label="Özel kanaldan paylaş"
            onPress={share}
            kind="secondary"
          />
        </NetworkCard>
      ) : null}
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} />
      ) : (
        <NetworkCard style={{ marginTop: 18 }}>
          {invites.length === 0 ? (
            <Text style={{ color: colors.muted }}>Henüz davet yok.</Text>
          ) : (
            invites.map((invite) => (
              <View
                key={invite.id}
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                }}
              >
                <Text style={{ color: colors.text, fontWeight: "800" }}>
                  Davet #{invite.id}
                </Text>
                <Text style={{ color: colors.muted, marginTop: 4 }}>
                  Son geçerlilik:{" "}
                  {new Date(invite.expiresAt).toLocaleString("tr-TR")}
                </Text>
                <Text
                  style={{
                    color: invite.usedAt ? colors.muted : colors.success,
                    marginTop: 2,
                  }}
                >
                  {invite.usedAt ? "Kullanıldı" : "Kullanılabilir"}
                </Text>
              </View>
            ))
          )}
        </NetworkCard>
      )}
    </NetworkScreen>
  );
}
