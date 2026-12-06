import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import {
  NetworkButton,
  NetworkCard,
  NetworkHeader,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  getGameLeaderboard,
  type NetworkGameId,
  type NetworkGameLeaderboardEntry,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

type PlayMode = "all" | "solo" | "team" | "club";

const GAMES: Array<{
  id: NetworkGameId;
  title: string;
  description: string;
  mode: "solo" | "team";
  icon: keyof typeof MaterialIcons.glyphMap;
  action: string;
  route: "/games/yilan" | "/games/network-sprint" | "/games/tabu";
  color: "accent" | "success" | "warning";
}> = [
  {
    id: "yilan",
    title: "Yılan 3D",
    description:
      "Üç boyutlu alanda yemi topla; yönünü, hızını ve rekorunu yönet.",
    mode: "solo",
    icon: "sports-esports",
    action: "Oyuna gir",
    route: "/games/yilan",
    color: "accent",
  },
  {
    id: "network-race",
    title: "Network Sprint",
    description:
      "Üç şeritli ağ pistinde engelleri aş, enerji topla ve deparını zamanla.",
    mode: "solo",
    icon: "flag",
    action: "Yarışa gir",
    route: "/games/network-sprint",
    color: "success",
  },
  {
    id: "tabu",
    title: "Tabu",
    description:
      "150 kart ve 5 deste. Aynı cihazda, canlı takım odasında veya kulübünle.",
    mode: "team",
    icon: "forum",
    action: "Tabu'yu aç",
    route: "/games/tabu",
    color: "warning",
  },
];

const MODE_OPTIONS: Array<{
  id: PlayMode;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}> = [
  { id: "all", label: "Tümü", icon: "grid-view" },
  { id: "solo", label: "Tekli", icon: "person-outline" },
  { id: "team", label: "Takımlı", icon: "groups" },
  { id: "club", label: "Kulüplü", icon: "diversity-3" },
];

const LEADERBOARD_GAMES: Array<{ id: NetworkGameId; label: string }> = [
  { id: "yilan", label: "Yılan 3D" },
  { id: "network-race", label: "Network Sprint" },
  { id: "tabu", label: "Tabu" },
];

export default function GamesScreen() {
  const router = useRouter();
  const { colors, scheme } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<PlayMode>("all");
  const [leaderboardGame, setLeaderboardGame] =
    useState<NetworkGameId>("yilan");
  const [leaders, setLeaders] = useState<NetworkGameLeaderboardEntry[]>([]);
  const [leaderError, setLeaderError] = useState("");
  const [loadingLeaders, setLoadingLeaders] = useState(false);
  const loadLeaders = useCallback(async () => {
    if (!user) {
      setLeaders([]);
      return;
    }
    setLoadingLeaders(true);
    try {
      setLeaders((await getGameLeaderboard(leaderboardGame, 10)).leaderboard);
      setLeaderError("");
    } catch {
      setLeaderError("Puan tablosu şu anda yüklenemedi.");
    } finally {
      setLoadingLeaders(false);
    }
  }, [leaderboardGame, user]);

  useEffect(() => {
    void loadLeaders();
  }, [loadLeaders]);

  const filteredGames = GAMES.filter((game) =>
    mode === "all"
      ? true
      : mode === "club"
        ? game.id === "tabu"
        : game.mode === mode,
  );
  const compact = width < 680;
  const heroBackground = scheme === "dark" ? colors.surface : colors.navy;
  const heroAccent = scheme === "dark" ? colors.accent : colors.accentSoft;
  const heroMuted = scheme === "dark" ? colors.muted : "#E2DDF7";

  return (
    <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 900 }}>
        <NetworkHeader
          title="Oyunlar"
          subtitle="NETWORK içinde kısa molalar, uzun rekabetler"
          onBack={() => safeBack(router)}
        />

        <View
          style={{
            minHeight: 180,
            overflow: "hidden",
            justifyContent: "space-between",
            padding: compact ? 20 : 26,
            borderRadius: 24,
            backgroundColor: heroBackground,
            marginBottom: 17,
          }}
        >
          <View
            style={{
              position: "absolute",
              right: -25,
              top: -50,
              opacity: 0.13,
            }}
          >
            <MaterialIcons
              name="sports-esports"
              size={230}
              color={heroAccent}
            />
          </View>
          <View style={{ maxWidth: 510 }}>
            <Text
              style={{
                color: heroAccent,
                fontSize: 13,
                fontWeight: "900",
                letterSpacing: 1.2,
              }}
            >
              NETWORK ARCADE
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: compact ? 27 : 34,
                fontWeight: "900",
                marginTop: 6,
              }}
            >
              Bir oyun seç, ritmi yakala.
            </Text>
            <Text style={{ color: heroMuted, lineHeight: 22, marginTop: 7 }}>
              Tek başına rekor kovala, takımınla yarış veya kulüp arkadaşlarınla
              canlı Tabu odası kur.
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginTop: 16,
            }}
          >
            <MaterialIcons name="bolt" size={19} color={heroAccent} />
            <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>
              Tekli · Takımlı · Kulüplü
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 12,
          }}
        >
          {MODE_OPTIONS.map((option) => {
            const selected = mode === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setMode(option.id)}
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  paddingHorizontal: 14,
                  borderRadius: 16,
                  backgroundColor: selected ? colors.accent : colors.surface,
                  borderWidth: 1,
                  borderColor: selected ? colors.accent : colors.border,
                }}
              >
                <MaterialIcons
                  name={option.icon}
                  size={18}
                  color={selected ? colors.surface : colors.muted}
                />
                <Text
                  style={{
                    color: selected ? colors.surface : colors.text,
                    fontWeight: "900",
                  }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {filteredGames.map((game) => {
            const accent = colors[game.color];
            const selectedClub = mode === "club";
            const featured = mode === "all" && game.id === "yilan";
            return (
              <Pressable
                key={game.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push(
                    selectedClub ? ("/clubs" as never) : (game.route as never),
                  )
                }
                style={({ pressed }) => ({
                  width: compact || featured ? "100%" : "47%",
                  minHeight: featured ? 220 : 190,
                  padding: 18,
                  borderRadius: 21,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  opacity: pressed ? 0.86 : 1,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View
                    style={{
                      width: featured ? 66 : 52,
                      height: featured ? 66 : 52,
                      borderRadius: featured ? 22 : 18,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: `${accent}1A`,
                    }}
                  >
                    <MaterialIcons name={game.icon} size={featured ? 36 : 28} color={accent} />
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: colors.elevated,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.muted,
                        fontSize: 12,
                        fontWeight: "900",
                      }}
                    >
                      {selectedClub
                        ? "KULÜP"
                        : game.mode === "solo"
                          ? "TEKLİ"
                          : "TAKIMLI"}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: colors.text, fontSize: featured ? 26 : 21, fontWeight: "900", marginTop: 15 }}>
                  {game.title}
                </Text>
                <Text
                  style={{
                    color: colors.muted,
                    lineHeight: 21,
                    marginTop: 5,
                    flex: 1,
                  }}
                >
                  {game.description}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 15,
                  }}
                >
                  <Text style={{ color: accent, fontWeight: "900" }}>
                    {selectedClub ? "Kulüplerini gör" : game.action}
                  </Text>
                  <MaterialIcons
                    name="arrow-forward"
                    size={17}
                    color={accent}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>

        {mode === "club" ? (
          <NetworkCard
            style={{
              marginTop: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <MaterialIcons
              name="verified-user"
              size={28}
              color={colors.accent}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "900" }}>
                Kulüp odaları üyelerle sınırlı
              </Text>
              <Text
                style={{ color: colors.muted, lineHeight: 20, marginTop: 3 }}
              >
                Bir kulüp seçip Tabu odası başlat. Oda koduyla katılanların da
                kulüp üyesi olması gerekir.
              </Text>
            </View>
            <NetworkButton
              label="Kulüplere git"
              kind="secondary"
              onPress={() => router.push("/clubs" as never)}
            />
          </NetworkCard>
        ) : null}

        <NetworkCard style={{ marginTop: 18 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <View>
              <Text
                style={{ color: colors.text, fontSize: 20, fontWeight: "900" }}
              >
                Global puan tablosu
              </Text>
              <Text style={{ color: colors.muted, marginTop: 4 }}>
                En yüksek toplam puan sıralaması
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Puan tablosunu yenile"
              onPress={() => void loadLeaders()}
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.elevated,
              }}
            >
              <MaterialIcons name="refresh" size={21} color={colors.accent} />
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginTop: 15,
              marginBottom: 10,
            }}
          >
            {LEADERBOARD_GAMES.map((game) => {
              const selected = leaderboardGame === game.id;
              return (
                <Pressable
                  key={game.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setLeaderboardGame(game.id)}
                  style={{
                    minHeight: 40,
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    borderRadius: 14,
                    backgroundColor: selected
                      ? colors.accentSoft
                      : colors.elevated,
                  }}
                >
                  <Text
                    style={{
                      color: selected ? colors.accent : colors.muted,
                      fontWeight: "900",
                    }}
                  >
                    {game.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!user ? (
            <Text style={{ color: colors.muted, paddingVertical: 8 }}>
              Puan tablosunu görmek için hesabına giriş yap.
            </Text>
          ) : loadingLeaders ? (
            <Text style={{ color: colors.muted, paddingVertical: 8 }}>
              Sıralama yükleniyor…
            </Text>
          ) : leaderError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.error, paddingVertical: 8 }}
            >
              {leaderError}
            </Text>
          ) : leaders.length ? (
            leaders.map((entry, index) => (
              <View
                key={entry.accountId}
                style={{
                  minHeight: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <Text
                  style={{ color: colors.accent, width: 32, fontWeight: "900" }}
                >
                  {String(index + 1).padStart(2, "0")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, color: colors.text, fontWeight: "700" }}
                >
                  {entry.displayName}
                  {entry.username ? ` · @${entry.username}` : ""}
                </Text>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: colors.accent, fontWeight: "900" }}>
                    {entry.totalPoints.toLocaleString("tr-TR")} puan
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {entry.gamesPlayed} oyun · rekor {entry.bestScore}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={{ color: colors.muted, paddingVertical: 8 }}>
              Bu oyunda henüz puan yok. İlk sırayı sen al.
            </Text>
          )}
        </NetworkCard>
      </View>
    </NetworkScreen>
  );
}
