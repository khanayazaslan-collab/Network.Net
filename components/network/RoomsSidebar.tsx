import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { listRooms, type RoomSummary } from "@/lib/network-rooms";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { NetworkAvatar } from "./NetworkUI";
import { useRoomPalette } from "./rooms-theme";

/** Discord tarzı kanal listesi: Sesli / Görüntülü kategoriler, katılımcılar altta, kullanıcı paneli en altta. */
export function RoomsSidebar({
  activeId,
  onSelect,
  width = 272,
}: {
  activeId?: string;
  onSelect: (room: RoomSummary) => void;
  width?: number;
}) {
  const router = useRouter();
  const ROOM = useRoomPalette();
  const { user } = useNetworkAuth();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () =>
      listRooms()
        .then((result) => active && setRooms(result.rooms))
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const category = (title: string, list: RoomSummary[]) => (
    <View style={{ marginBottom: 14 }}>
      <Text
        style={{
          color: ROOM.muted,
          fontSize: 11.5,
          fontWeight: "800",
          letterSpacing: 1.2,
          paddingHorizontal: 14,
          marginBottom: 4,
        }}
      >
        {title}
      </Text>
      {list.length === 0 ? (
        <Text style={{ color: ROOM.muted, fontSize: 13, paddingHorizontal: 14, opacity: 0.7 }}>
          Açık oda yok
        </Text>
      ) : (
        list.map((room) => {
          const active = room.id === activeId;
          return (
            <View key={room.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${room.name} odasına geç`}
                onPress={() => onSelect(room)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 9,
                  minHeight: 38,
                  marginHorizontal: 8,
                  paddingHorizontal: 8,
                  borderRadius: 8,
                  backgroundColor: active ? ROOM.accentSoft : "transparent",
                }}
              >
                <MaterialIcons
                  name={room.kind === "video" ? "videocam" : room.kind === "text" ? "chat" : "volume-up"}
                  size={19}
                  color={active ? ROOM.text : ROOM.muted}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    color: active ? ROOM.text : ROOM.muted,
                    fontWeight: active ? "800" : "600",
                    fontSize: 15,
                  }}
                >
                  {room.name}
                </Text>
                {room.locked ? (
                  <MaterialIcons name="lock" size={14} color={ROOM.muted} />
                ) : null}
                <Text style={{ color: ROOM.muted, fontSize: 12 }}>
                  {room.count}/{room.max}
                </Text>
              </Pressable>
              {room.participants.map((member) => (
                <View
                  key={member.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingLeft: 38,
                    minHeight: 30,
                  }}
                >
                  <NetworkAvatar
                    name={member.displayName}
                    mediaId={member.avatarId}
                    size={22}
                  />
                  <Text numberOfLines={1} style={{ color: ROOM.muted, fontSize: 13.5, flex: 1 }}>
                    {member.displayName}
                  </Text>
                </View>
              ))}
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <View
      style={{
        width,
        backgroundColor: ROOM.panel,
        borderRightWidth: 1,
        borderRightColor: ROOM.line,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 14,
          minHeight: 56,
          borderBottomWidth: 1,
          borderBottomColor: ROOM.line,
          gap: 10,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Akışa dön"
          onPress={() => router.navigate("/" as never)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            backgroundColor: ROOM.accent,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="hub" size={20} color="#fff" />
        </Pressable>
        <Text style={{ color: ROOM.text, fontWeight: "900", fontSize: 16, flex: 1, letterSpacing: 0.4 }}>
          Odalar
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yeni oda oluştur"
          onPress={() => setCreating(true)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: ROOM.panel2,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="add" size={20} color={ROOM.text} />
        </Pressable>
      </View>
      <CreateRoomDialog
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(room) => {
          setCreating(false);
          onSelect(room);
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 14 }}>
        {category("SESLİ ODALAR", rooms.filter((room) => room.kind === "voice"))}
        {category("GÖRÜNTÜLÜ ODALAR", rooms.filter((room) => room.kind === "video"))}
        {category("YAZILI ODALAR", rooms.filter((room) => room.kind === "text"))}
      </ScrollView>
      {user ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 10,
            backgroundColor: ROOM.rail,
          }}
        >
          <NetworkAvatar name={user.displayName} mediaId={user.avatarId} size={36} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: ROOM.text, fontWeight: "800", fontSize: 14 }}>
              {user.displayName}
            </Text>
            <Text style={{ color: ROOM.live, fontSize: 12 }}>Çevrimiçi</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
