import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, Switch, Text, TextInput, View } from "react-native";
import { apiErrorMessage } from "@/lib/network-api";
import {
  createRoom,
  type RoomKind,
  type RoomSummary,
} from "@/lib/network-rooms";
import { useRoomPalette } from "./rooms-theme";

const KINDS: {
  kind: RoomKind;
  label: string;
  hint: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  { kind: "voice", label: "Sesli", hint: "Mikrofonla konuşma", icon: "volume-up" },
  { kind: "video", label: "Görüntülü", hint: "Kamera ve mikrofon", icon: "videocam" },
  { kind: "text", label: "Yazılı", hint: "Yalnızca mesajlaşma", icon: "chat" },
];

/** Oda kur penceresi: tür (sesli/görüntülü/yazılı) ve isteğe bağlı parola. */
export function CreateRoomDialog({
  visible,
  onClose,
  onCreated,
  clubId,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (room: RoomSummary) => void;
  clubId?: number;
}) {
  const ROOM = useRoomPalette();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<RoomKind>("voice");
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!name.trim()) return setError("Oda adı gerekli.");
    if (locked && password.length < 4)
      return setError("Parola en az 4 karakter olmalı.");
    setBusy(true);
    try {
      const result = await createRoom(
        name.trim(),
        kind,
        locked ? password : undefined,
        clubId,
      );
      setName("");
      setPassword("");
      setLocked(false);
      onCreated(result.room);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Oda açılamadı."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(6,7,16,0.7)",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 460,
            borderRadius: 22,
            padding: 22,
            backgroundColor: ROOM.panel,
            borderWidth: 1,
            borderColor: ROOM.line,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ flex: 1, color: ROOM.text, fontSize: 21, fontWeight: "900" }}>
              Oda kur
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kapat"
              onPress={onClose}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: ROOM.panel2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="close" size={20} color={ROOM.text} />
            </Pressable>
          </View>
          <Text style={{ color: ROOM.muted, fontWeight: "700", marginTop: 16, marginBottom: 6 }}>
            Oda adı
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Örn. Akşam sohbeti"
            placeholderTextColor={ROOM.muted}
            maxLength={60}
            style={{
              minHeight: 46,
              borderRadius: 10,
              paddingHorizontal: 14,
              backgroundColor: ROOM.bg,
              color: ROOM.text,
            }}
          />
          <Text style={{ color: ROOM.muted, fontWeight: "700", marginTop: 16, marginBottom: 8 }}>
            Oda türü
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {KINDS.map((item) => {
              const active = kind === item.kind;
              return (
                <Pressable
                  key={item.kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setKind(item.kind)}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    alignItems: "center",
                    gap: 4,
                    backgroundColor: active ? ROOM.accentSoft : ROOM.panel2,
                    borderWidth: 2,
                    borderColor: active ? ROOM.accent : "transparent",
                  }}
                >
                  <MaterialIcons name={item.icon} size={24} color={ROOM.text} />
                  <Text style={{ color: ROOM.text, fontWeight: "800" }}>{item.label}</Text>
                  <Text style={{ color: ROOM.muted, fontSize: 11, textAlign: "center" }}>
                    {item.hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: 18,
              gap: 10,
            }}
          >
            <MaterialIcons name={locked ? "lock" : "lock-open"} size={22} color={ROOM.muted} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: ROOM.text, fontWeight: "800" }}>
                {locked ? "Şifreli oda" : "Şifresiz oda"}
              </Text>
              <Text style={{ color: ROOM.muted, fontSize: 12 }}>
                {locked
                  ? "Katılmak için parola gerekir."
                  : "Herkes doğrudan katılabilir."}
              </Text>
            </View>
            <Switch
              value={locked}
              onValueChange={setLocked}
              accessibilityLabel="Odayı şifrele"
            />
          </View>
          {locked ? (
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Oda parolası (en az 4 karakter)"
              placeholderTextColor={ROOM.muted}
              secureTextEntry
              maxLength={64}
              style={{
                minHeight: 46,
                borderRadius: 10,
                paddingHorizontal: 14,
                marginTop: 12,
                backgroundColor: ROOM.bg,
                color: ROOM.text,
              }}
            />
          ) : null}
          {error ? (
            <Text style={{ color: ROOM.danger, marginTop: 12, fontWeight: "700" }}>
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={submit}
            style={{
              marginTop: 20,
              minHeight: 50,
              borderRadius: 25,
              backgroundColor: ROOM.live,
              alignItems: "center",
              justifyContent: "center",
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text style={{ color: "#06241D", fontWeight: "900", fontSize: 16 }}>
              {busy ? "Açılıyor…" : "Odayı aç"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
