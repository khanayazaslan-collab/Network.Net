import { Text } from "react-native";
import { useRouter } from "expo-router";
import { NetworkHeader, NetworkScreen } from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
export default function ModeratorWebOnly() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  return (
    <NetworkScreen>
      <NetworkHeader title="Web yönetim alanı" onBack={() => safeBack(router)} />
      <Text style={{ color: colors.text, lineHeight: 24 }}>
        Moderatör ekleme ve yetki yönetimi yalnızca NETWORK web sürümünde
        kullanılabilir. Tarayıcıdan aynı Docka hesabıyla giriş yapın.
      </Text>
    </NetworkScreen>
  );
}
