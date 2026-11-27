import { View, Text } from "react-native";
import { STAFF_PERMISSIONS, type StaffPermission } from "@shared/site-design";
import { NetworkSwitchRow } from "@/components/network/NetworkUI";
import { PERMISSION_LABELS, toggleStaffPermission } from "@/lib/network-staff";
import { useNetworkTheme } from "@/lib/network-theme";
export function PermissionFields({
  value,
  onChange,
}: {
  value: StaffPermission[];
  onChange: (v: StaffPermission[]) => void;
}) {
  const { colors } = useNetworkTheme();
  return (
    <View>
      <Text
        style={{
          color: colors.text,
          fontSize: 17,
          fontWeight: "700",
          marginVertical: 8,
        }}
      >
        Hesap izinleri
      </Text>
      {STAFF_PERMISSIONS.map((permission) => (
        <NetworkSwitchRow
          key={permission}
          label={PERMISSION_LABELS[permission].title}
          description={PERMISSION_LABELS[permission].description}
          value={value.includes(permission)}
          onValueChange={(enabled) =>
            onChange(toggleStaffPermission(value, permission, enabled))
          }
        />
      ))}
      <Text
        style={{
          color: colors.muted,
          fontSize: 12,
          lineHeight: 18,
          marginVertical: 8,
        }}
      >
        Yeni moderatör ekleme ve kurucu yetkileri yalnızca Docka'ya aittir.
        Tasarımı yayınlama, düzenleme iznini de içerir.
      </Text>
    </View>
  );
}
