import { Text } from "react-native";
import { useRouter } from "expo-router";
import { NetworkScreen, NetworkHeader } from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
export default function DesignWebOnly() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  return (
    <NetworkScreen>
      <NetworkHeader
        title="Web görsel düzenleyici"
        onBack={() => safeBack(router)}
      />
      <Text style={{ color: colors.text, lineHeight: 24 }}>
        Görsel düzenleyici yalnızca NETWORK web sürümünde açılır. Yayınladığınız
        ortak tema mobilde de uygulanır; mobil sayfa düzeni değişmez.
      </Text>
    </NetworkScreen>
  );
}
