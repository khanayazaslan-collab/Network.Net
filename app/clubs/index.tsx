import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  NetworkButton,
  NetworkCard,
  NetworkEmpty,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { apiErrorMessage, createClub, joinClub, listClubs, type NetworkClub } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function ClubsScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [clubs, setClubs] = useState<NetworkClub[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    try { setClubs((await listClubs()).clubs); } catch { setError("Kulüpler yüklenemedi."); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const create = async () => {
    if (loading) return;
    setLoading(true); setError(null);
    try {
      const result = await createClub(name, description, password.trim() || undefined);
      router.push(`/clubs/${result.clubId}` as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Kulüp oluşturulamadı.")); }
    finally { setLoading(false); }
  };
  const open = async (club: NetworkClub) => {
    try {
      if (!club.role && club.locked) {
        router.push(`/clubs/${club.id}` as never);
        return;
      }
      // Parolasız kulüplerde otomatik üyelik; parolalı kulüpte giriş ekranı açılır.
      if (!club.role) await joinClub(club.id);
      router.push(`/clubs/${club.id}` as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Kulübe katılınamadı.")); }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Kulüpler" subtitle="Topluluklar ve kanallar" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      <NetworkButton label="Kesişim akışlarını aç" kind="secondary" onPress={() => router.push("/shared-feeds" as never)} style={{ marginBottom: 12 }} />
      <NetworkCard>
        <Text style={{ color: colors.text, fontSize: 19, fontWeight: "800", marginBottom: 6 }}>Yeni kulüp kur</Text>
        <Text style={{ color: colors.muted, marginBottom: 8 }}>Kulüp oluşturma NETWORKER veya üstü premium gerektirir.</Text>
        <NetworkField label="Kulüp adı" value={name} onChangeText={setName} maxLength={60} />
        <NetworkField label="Açıklama" value={description} onChangeText={setDescription} maxLength={500} />
        <NetworkField label="Kulüp parolası (isteğe bağlı)" value={password} onChangeText={setPassword} maxLength={256} secureTextEntry />
        <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>Parola belirleyerek kulübü davetli üyelerle sınırla. En az 12 karakter kullan.</Text>
        <NetworkButton label="Kulüp oluştur" onPress={() => void create()} loading={loading} disabled={!name.trim() || (!!password.trim() && password.trim().length < 12)} />
      </NetworkCard>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginVertical: 12 }}>Keşfedilecek kulüpler</Text>
      {clubs.length ? clubs.map((club) => (
        <Pressable key={club.id} onPress={() => void open(club)} accessibilityRole="button">
          <NetworkCard>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.accent, fontWeight: "900", fontSize: 20 }}>{club.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{club.name}</Text>
                <Text style={{ color: colors.muted, marginTop: 3 }}>{club.memberCount} üye · {club.locked ? "🔒 Parolalı" : club.role ? "Üyesin" : "Katıl"}</Text>
              </View>
            </View>
            {club.description ? <Text style={{ color: colors.muted, marginTop: 10 }}>{club.description}</Text> : null}
          </NetworkCard>
        </Pressable>
      )) : <NetworkEmpty title="Henüz kulüp yok" body="Premium hesabınla ilk kulübü kurabilirsin." />}
    </NetworkScreen>
  );
}
