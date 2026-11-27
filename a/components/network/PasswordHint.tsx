import { Text } from "react-native";
import { useNetworkTheme } from "@/lib/network-theme";
export function PasswordHint() {
  const { colors } = useNetworkTheme();
  return (
    <Text
      style={{
        color: colors.muted,
        fontSize: 13,
        lineHeight: 19,
        marginTop: -5,
        marginBottom: 12,
      }}
    >
      Parola 12–256 karakter olmalı. Parola bu cihazda saklanmaz.
    </Text>
  );
}
