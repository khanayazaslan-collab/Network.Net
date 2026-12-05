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
import { CreateRoomDialog } from "@/components/network/CreateRoomDialog";
import { RoomsSidebar } from "@/components/network/RoomsSidebar";
import { useRoomPalette } from "@/components/network/rooms-theme";
import { listRooms, type RoomSummary } from "@/lib/network-rooms";
import { MenuButton, useOpenNavigationDrawer } from "@/components/network/NavigationContext";

export default function RoomsScreen() {
  const router = useRouter();
  const ROOM = useRoomPalette();
  const { width } = useWindowDimensions();
  const openNavigation = useOpenNavigationDrawer();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [creating, setCreating] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = () =>
        listRooms()
          .then((result) => active && setRooms(result.rooms))
          .catch(() => undefined);
      void load();
      const timer = setInterval(load, Platform.OS === "web" ? 4_000 : 10_000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, []),
  );

  const open = (room: RoomSummary) => router.push(`/room/${room.id}` as never);
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: ROOM.bg }}>
      {width >= 900 ? <RoomsSidebar onSelect={open} /> : null}
      <ScrollView contentContainerStyle={{ padding: Platform.OS === "web" ? 28 : 18 }}>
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
            {openNavigation ? <MenuButton onPress={openNavigation} /> : null}
            <View style={{ width: 54, height: 54, borderRadius: 17, backgroundColor: ROOM.accent, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="graphic-eq" size={30} color="#fff" />
            </View>
          </View>
          <Text style={{ color: ROOM.text, fontSize: 28, fontWeight: "900" }}>
            Odalar
          </Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/clubs" as never)} style={{ alignSelf: "flex-start", minHeight: 40, justifyContent: "center", marginTop: 8 }}>
            <Text style={{ color: ROOM.live, fontWeight: "800" }}>Kulüpleri keşfet →</Text>
          </Pressable>
          <Text style={{ color: ROOM.muted, fontSize: 15.5, lineHeight: 23, marginTop: 8, maxWidth: 560 }}>
            Üyelerle sesli ya da görüntülü konuş. Açık bir odaya katıl veya yeni
            oda kur. Katılırken cihazın kamera ve mikrofon izni istenir.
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
          setRooms((current) => [room, ...current.filter((item) => item.id !== room.id)]);
          open(room);
        }}
      />
    </View>
  );
}
