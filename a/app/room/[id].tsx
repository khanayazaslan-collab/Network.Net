import { useRouter } from "expo-router";
import { Text } from "react-native";
import {
  NetworkHeader,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

/** Native yedek: odalar şimdilik yalnızca web'de çalışır. */
export default function RoomNativeFallback() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  return (
    <NetworkScreen>
      <NetworkHeader title="Oda" onBack={() => safeBack(router)} />
      <Text style={{ color: colors.muted }}>
        Sesli ve görüntülü odalar şimdilik web sürümünde kullanılabilir.
      </Text>
    </NetworkScreen>
  );
}
