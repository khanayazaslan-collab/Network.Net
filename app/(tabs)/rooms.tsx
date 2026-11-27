import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  NetworkHeader,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { CreateRoomDialog } from "@/components/network/CreateRoomDialog";
import { RoomsSidebar } from "@/components/network/RoomsSidebar";
import { ROOM } from "@/components/network/rooms-theme";
import { listRooms, type RoomSummary } from "@/lib/network-rooms";
import { useNetworkTheme } from "@/lib/network-theme";

export default function RoomsScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { width } = useWindowDimensions();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [creating, setCreating] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "web") return undefined;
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
    }, []),
  );

  if (Platform.OS !== "web")
    return (
      <NetworkScreen scroll>
        <NetworkHeader
          title="Odalar"
          subtitle="Sesli ve görüntülü odalar şimdilik web sürümünde"
        />
        <Text style={{ color: colors.muted }}>
          Odalara tarayıcıdan katılabilirsin.
        </Text>
      </NetworkScreen>
    );

  const open = (room: RoomSummary) => router.push(`/room/${room.id}` as never);
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: ROOM.bg }}>
      {width >= 900 ? <RoomsSidebar onSelect={open} /> : null}
      <ScrollView contentContainerStyle={{ padding: 28 }}>
        <View
          style={{
            borderRadius: 22,
            padding: 28,
            backgroundColor: ROOM.panel,
            borderWidth: 1,
            borderColor: ROOM.line,
            marginBottom: 24,
          }}
        >
          <View
            style={{
              width: 54,
              height: 54,
              borderRadius: 17,
              backgroundColor: ROOM.accent,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <MaterialIcons name="graphic-eq" size={30} color="#fff" />
          </View>
          <Text style={{ color: ROOM.text, fontSize: 28, fontWeight: "900" }}>
            Odalar
          </Text>
          <Text style={{ color: ROOM.muted, fontSize: 15.5, lineHeight: 23, marginTop: 8, maxWidth: 560 }}>
            Üyelerle sesli ya da görüntülü konuş. Soldaki listeden bir odaya
            geç ya da artı düğmesiyle yeni bir oda aç. Katılırken tarayıcı
            kamera/mikrofon iznini isteyecek; istemezsen dinleyici olarak girebilirsin.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setCreating(true)}
            style={{
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginTop: 18,
              minHeight: 48,
              paddingHorizontal: 22,
              borderRadius: 24,
              backgroundColor: ROOM.live,
            }}
          >
            <MaterialIcons name="add" size={22} color="#06241D" />
            <Text style={{ color: "#06241D", fontWeight: "900", fontSize: 16 }}>
              Oda kur
            </Text>
          </Pressable>
        </View>
        <Text style={{ color: ROOM.text, fontSize: 18, fontWeight: "800", marginBottom: 12 }}>
          Şu an açık
        </Text>
        {rooms.length === 0 ? (
          <Text style={{ color: ROOM.muted }}>
            Henüz açık oda yok.{width < 900 ? " Odayı oluşturmak için ekranı genişlet." : " Sol üstteki + ile ilk odayı aç."}
          </Text>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            {rooms.map((room) => (
              <Pressable
                key={room.id}
                accessibilityRole="button"
                onPress={() => open(room)}
                style={{
                  width: 260,
                  padding: 16,
                  borderRadius: 16,
                  backgroundColor: ROOM.panel,
                  borderWidth: 1,
                  borderColor: ROOM.line,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialIcons
                    name={room.kind === "video" ? "videocam" : room.kind === "text" ? "chat" : "volume-up"}
                    size={20}
                    color={ROOM.live}
                  />
                  <Text numberOfLines={1} style={{ color: ROOM.text, fontWeight: "800", fontSize: 16, flex: 1 }}>
                    {room.name}
                  </Text>
                </View>
                <Text style={{ color: ROOM.muted, marginTop: 8, fontSize: 13 }} numberOfLines={2}>
                  {room.participants.map((p) => p.displayName).join(", ")}
                </Text>
                <Text style={{ color: ROOM.live, marginTop: 10, fontWeight: "800", fontSize: 13 }}>
                  {room.locked ? "🔒 " : ""}{room.count}/{room.max} kişi · Katıl →
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <CreateRoomDialog
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(room) => {
          setCreating(false);
          open(room);
        }}
      />
    </View>
  );
}
