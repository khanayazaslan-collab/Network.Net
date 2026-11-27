import { DesignBlocks } from "@/components/design/DesignBlocks";
import { DesignPageBody } from "@/components/design/DesignPageBody";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { NetworkUser } from "@shared/network";
import { MemberRow } from "@/components/network/MemberRow";
import {
  NetworkButton,
  NetworkCard,
  NetworkConfirm,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ReportDialog } from "@/components/network/ReportDialog";
import {
  apiErrorMessage,
  blockUser,
  discover,
  followUser,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
export default function DiscoverScreen() {
  const router = useRouter();
  const { colors, fontFamily } = useNetworkTheme();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<NetworkUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<NetworkUser | null>(null);
  const [reportTarget, setReportTarget] = useState<NetworkUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const search = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await discover(query.trim());
      setUsers(result.users);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Arama yapılamadı."));
    } finally {
      setLoading(false);
    }
  };
  const follow = async (member: NetworkUser) => {
    try {
      const result = await followUser(member.id);
      setUsers((items) =>
        items.map((item) =>
          item.id === member.id
            ? { ...item, following: result.following }
            : item,
        ),
      );
    } catch (cause) {
      setError(apiErrorMessage(cause, "Takip güncellenemedi."));
    }
  };
  const block = async () => {
    if (!blockTarget) return;
    try {
      await blockUser(blockTarget.id);
      setUsers((items) => items.filter((item) => item.id !== blockTarget.id));
      setNotice("Üye engellendi.");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Üye engellenemedi."));
    } finally {
      setBlockTarget(null);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Keşfet" subtitle="Davetli üyeleri bul" />
      <DesignBlocks page="discover" slot="top" />
      <DesignPageBody page="discover">
        <NetworkField
          label="Ara"
          value={query}
          onChangeText={setQuery}
          placeholder="İsim veya e-posta"
          onSubmitEditing={search}
          returnKeyType="search"
        />
        <NetworkButton
          label="Ara"
          onPress={search}
          loading={loading}
          icon="search"
        />
        <NetworkInlineMessage message={error} />
        <NetworkInlineMessage message={notice} kind="success" />
        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 28 }} />
        ) : users.length === 0 ? (
          <View style={{ paddingTop: 32 }}>
            <Text
              style={{
                color: colors.text,
                fontFamily,
                fontSize: 21,
                fontWeight: "700",
              }}
            >
              Sonuç yok.
            </Text>
            <Text
              style={{
                color: colors.muted,
                fontSize: 15,
                lineHeight: 22,
                marginTop: 7,
              }}
            >
              Aramayı başlatınca yalnızca sunucudan gelen gerçek üyeler
              gösterilir.
            </Text>
          </View>
        ) : (
          <NetworkCard style={{ marginTop: 18 }}>
            {users.map((member) => (
              <View
                key={member.id}
                style={{ flexDirection: "row", alignItems: "center" }}
              >
                <View style={{ flex: 1 }}>
                  <MemberRow
                    user={member}
                    onPress={() => router.push(`/profile/${member.id}`)}
                    actionLabel={member.following ? "Takipte" : "Takip et"}
                    onFollow={() => follow(member)}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${member.displayName} üyesini bildir`}
                  onPress={() => setReportTarget(member)}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontSize: 18 }}>···</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${member.displayName} üyesini engelle`}
                  onPress={() => setBlockTarget(member)}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ))}
          </NetworkCard>
        )}
        {users.length > 0 ? (
          <NetworkButton
            label="Üyeye dokunarak profili aç"
            kind="quiet"
            onPress={() => undefined}
            style={{ marginTop: 6 }}
          />
        ) : null}
      </DesignPageBody>
      <DesignBlocks page="discover" slot="bottom" />
      <NetworkConfirm
        visible={blockTarget !== null}
        title="Üye engellensin mi?"
        body="Bu üyenin profili, gönderileri ve mesaj erişimi kısıtlanır."
        confirmLabel="Engelle"
        danger
        onCancel={() => setBlockTarget(null)}
        onConfirm={block}
      />
      <ReportDialog
        visible={reportTarget !== null}
        userId={reportTarget?.id}
        onClose={() => setReportTarget(null)}
        onDone={(message) => {
          setReportTarget(null);
          setNotice(message);
        }}
      />
    </NetworkScreen>
  );
}
