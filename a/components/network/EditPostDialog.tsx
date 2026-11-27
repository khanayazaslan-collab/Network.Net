import { Modal, Text, View } from "react-native";
import { useState } from "react";
import type { NetworkPost } from "@shared/network";
import { updatePost } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkButton, NetworkField, NetworkInlineMessage } from "./NetworkUI";
export function EditPostDialog({
  post,
  onClose,
  onDone,
}: {
  post: NetworkPost | null;
  onClose: () => void;
  onDone: (post: NetworkPost) => void;
}) {
  const { colors } = useNetworkTheme();
  const [body, setBody] = useState(post?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  if (!post) return null;
  const submit = async () => {
    setError(null);
    if (body.trim().length > 2000)
      return setError("Gönderi 2000 karakteri aşamaz.");
    setLoading(true);
    try {
      const result = await updatePost(post.id, body.trim());
      onDone(result.post);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Gönderi düzenlenemedi.",
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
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
            Gönderiyi düzenle
          </Text>
          <NetworkInlineMessage message={error} />
          <NetworkField
            label="Metin"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={2000}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}
          >
            <NetworkButton label="Vazgeç" kind="quiet" onPress={onClose} />
            <NetworkButton label="Kaydet" onPress={submit} loading={loading} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
