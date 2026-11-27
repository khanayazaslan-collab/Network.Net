import { Modal, Text, View } from "react-native";
import { useState } from "react";
import { report } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkButton, NetworkField, NetworkInlineMessage } from "./NetworkUI";
export function ReportDialog({
  visible,
  userId,
  postId,
  onClose,
  onDone,
}: {
  visible: boolean;
  userId?: number;
  postId?: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { colors } = useNetworkTheme();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setError(null);
    if (!reason.trim()) return setError("Bir bildirim nedeni yaz.");
    setLoading(true);
    try {
      const result = await report({
        userId,
        postId,
        reason: reason.trim(),
        details: details.trim() || undefined,
      });
      setReason("");
      setDetails("");
      onDone(result.message || "Bildirim alındı.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Bildirim gönderilemedi.",
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.42)",
          alignItems: "center",
          justifyContent: "center",
          padding: 22,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 440,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 12,
            padding: 20,
          }}
        >
          <Text
            style={{
              color: colors.text,
              fontFamily: "serif",
              fontSize: 23,
              fontWeight: "700",
            }}
          >
            Bildir
          </Text>
          <Text
            style={{
              color: colors.muted,
              fontSize: 14,
              lineHeight: 20,
              marginTop: 6,
              marginBottom: 14,
            }}
          >
            Bu içerik moderasyon için yöneticilere iletilir.
          </Text>
          <NetworkInlineMessage message={error} />
          <NetworkField
            label="Neden"
            value={reason}
            onChangeText={setReason}
            placeholder="Kısa bir neden"
            maxLength={160}
          />
          <NetworkField
            label="Detay (isteğe bağlı)"
            value={details}
            onChangeText={setDetails}
            placeholder="Ne olduğunu anlat"
            multiline
            maxLength={800}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}
          >
            <NetworkButton label="Vazgeç" kind="quiet" onPress={onClose} />
            <NetworkButton label="Bildir" onPress={submit} loading={loading} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
