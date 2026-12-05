import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkScreen } from "@/components/network/NetworkUI";
import { getYilanLeaderboard, type YilanLeaderboardEntry } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function GamesScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [leaders, setLeaders] = useState<YilanLeaderboardEntry[]>([]);
  const [leaderError, setLeaderError] = useState("");
  const loadLeaders = useCallback(async () => {
    if (!user) return;
    try { setLeaders((await getYilanLeaderboard(10)).leaderboard); setLeaderError(""); }
    catch { setLeaderError("Puan tablosu şu anda yüklenemedi."); }
  }, [user]);
  useEffect(() => { void loadLeaders(); }, [loadLeaders]);
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Oyunlar" subtitle="NETWORK içinde kısa molalar" onBack={() => safeBack(router)} />
      <NetworkCard style={{ alignItems: "center", paddingVertical: 34 }}>
        <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
          <MaterialIcons name="sports-esports" size={40} color={colors.accent} />
        </View>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "900", textAlign: "center" }}>Yılan</Text>
        <Text style={{ color: colors.muted, lineHeight: 22, textAlign: "center", marginTop: 8, maxWidth: 380 }}>
          Yemi topla, duvarlara ve kendi kuyruğuna çarpmadan ilerle. Her yem 10 puan kazandırır. Puanların global sıralamaya eklenir.
        </Text>
        <NetworkButton label="Yılan oyununu aç" icon="play-arrow" onPress={() => router.push("/games/yilan" as never)} style={{ marginTop: 18, alignSelf: "center" }} />
      </NetworkCard>
      <NetworkCard style={{ alignItems: "center", paddingVertical: 26, marginTop: 14 }}>
        <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
          <MaterialIcons name="emoji-events" size={40} color={colors.accent} />
        </View>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "900", textAlign: "center" }}>Piksel Derby · Son Düzlük</Text>
        <Text style={{ color: colors.muted, lineHeight: 22, textAlign: "center", marginTop: 8, maxWidth: 380 }}>
          Kıvılcım’ı üç atlı bir piksel yarışında finişe taşı. Depar enerjini yönet ve doğru anda hızlan.
        </Text>
        <NetworkButton label="Piksel Derby oyna" icon="flag" onPress={() => router.push("/games/at-yarisi" as never)} style={{ marginTop: 18, alignSelf: "center" }} />
      </NetworkCard>
      <NetworkCard style={{ alignItems: "center", paddingVertical: 26, marginTop: 14 }}>
        <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
          <MaterialIcons name="quiz" size={40} color={colors.accent} />
        </View>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "900", textAlign: "center" }}>Sakın Söyle!</Text>
        <Text style={{ color: colors.muted, lineHeight: 22, textAlign: "center", marginTop: 8, maxWidth: 380 }}>
          Quiz sorusunun cevabını yasaklı kelimeleri kullanmadan anlat. İki takım aynı cihazda sırayla oynayabilir.
        </Text>
        <NetworkButton label="Sakın Söyle oyununu aç" icon="play-arrow" onPress={() => router.push("/games/sakin-soyle" as never)} style={{ marginTop: 18, alignSelf: "center" }} />
      </NetworkCard>
      <NetworkCard style={{ marginTop: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "900" }}>Global puan tablosu</Text>
          <Pressable accessibilityRole="button" onPress={() => void loadLeaders()}><Text style={{ color: colors.accent, fontWeight: "800" }}>Yenile</Text></Pressable>
        </View>
        {!user ? <Text style={{ color: colors.muted }}>Puan tablosunu görmek için hesabına giriş yap.</Text> : leaderError ? <Text style={{ color: colors.muted }}>{leaderError}</Text> : leaders.length ? leaders.map((entry,index) => <View key={entry.accountId} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: index ? 1 : 0, borderTopColor: colors.border }}><Text style={{ color: colors.accent, width: 30, fontWeight: "900" }}>#{index + 1}</Text><Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontWeight: "700" }}>{entry.displayName}{entry.username ? ` · @${entry.username}` : ""}</Text><Text style={{ color: colors.accent, fontWeight: "900" }}>{entry.totalPoints.toLocaleString("tr-TR")} puan</Text></View>) : <Text style={{ color: colors.muted }}>Henüz puan kazanan yok. İlk oyununu başlat!</Text>}
      </NetworkCard>
    </NetworkScreen>
  );
}
