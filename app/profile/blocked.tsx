import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { NetworkUser } from "@shared/network";
import { MemberRow } from "@/components/network/MemberRow";
import {
  NetworkCard,
  NetworkEmpty,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  getBlockedUsers,
  unblockUser,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
export default function BlockedScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [users, setUsers] = useState<NetworkUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setUsers((await getBlockedUsers()).users);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Engellenen üyeler alınamadı."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
  const unblock = async (id: number) => {
    try {
      await unblockUser(id);
      setUsers((items) => items.filter((item) => item.id !== id));
    } catch (cause) {
      setError(apiErrorMessage(cause, "Engel kaldırılamadı."));
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Engellenen üyeler" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : users.length === 0 ? (
        <NetworkEmpty
          title="Engellenen üye yok."
          body="Engellediğin üyeler burada görünür."
        />
      ) : (
        <NetworkCard>
          {users.map((member) => (
            <View
              key={member.id}
              style={{ flexDirection: "row", alignItems: "center" }}
            >
              <View style={{ flex: 1 }}>
                <MemberRow user={member} />
              </View>
              <Text
                onPress={() => unblock(member.id)}
                accessibilityRole="button"
                style={{
                  color: colors.accent,
                  fontWeight: "800",
                  minHeight: 44,
                  paddingTop: 12,
                }}
              >
                Engeli kaldır
              </Text>
            </View>
          ))}
        </NetworkCard>
      )}
    </NetworkScreen>
  );
}
