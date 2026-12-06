import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  NetworkButton,
  NetworkCard,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  getGameLeaderboard,
  submitNetworkGameScore,
  type NetworkGameLeaderboardEntry,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

type Stage = "ready" | "countdown" | "racing" | "finished";
type TrackItem = {
  id: number;
  lane: number;
  progress: number;
  kind: "barrier" | "energy";
};
type FinishReason = "crash" | "finish";

const BEST_SCORE_KEY = "network.games.network-race.best";
const FINISH_DISTANCE = 1_500;
const LANE_COUNT = 3;
const RACERS = [
  { name: "Yel", pace: 29, color: "#3A9A90" },
  { name: "Poyraz", pace: 27, color: "#E6A53D" },
];

export default function AtYarisiScreen() {
  const router = useRouter();
  const { clubId } = useLocalSearchParams<{ clubId?: string }>();
  const { colors, scheme } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const { width } = useWindowDimensions();
  const compact = width < 430;
  const trackHeight = Math.max(300, Math.min(480, width * 0.94));
  const trackBackground =
    scheme === "dark" ? colors.background : colors.navy;
  const [stage, setStage] = useState<Stage>("ready");
  const [countdown, setCountdown] = useState(3);
  const [lane, setLane] = useState(1);
  const [items, setItems] = useState<TrackItem[]>([]);
  const [stamina, setStamina] = useState(100);
  const [boosting, setBoosting] = useState(false);
  const [distance, setDistance] = useState(0);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [place, setPlace] = useState<number | null>(null);
  const [finishReason, setFinishReason] = useState<FinishReason>("finish");
  const [leaders, setLeaders] = useState<NetworkGameLeaderboardEntry[]>([]);
  const [message, setMessage] = useState("");
  const [scoreMessage, setScoreMessage] = useState("");
  const laneRef = useRef(1);
  const itemsRef = useRef<TrackItem[]>([]);
  const staminaRef = useRef(100);
  const boostingRef = useRef(false);
  const distanceRef = useRef(0);
  const scoreRef = useRef(0);
  const bestScoreRef = useRef(0);
  const ticksRef = useRef(0);
  const nextItemIdRef = useRef(0);
  const opponentDistancesRef = useRef([0, 0]);
  const startedAtRef = useRef(0);
  const savedRef = useRef(false);
  const finishedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const leadersLoadRef = useRef<() => Promise<void>>(async () => undefined);

  const loadLeaders = useCallback(async () => {
    if (!user) {
      setLeaders([]);
      return;
    }
    try {
      setLeaders((await getGameLeaderboard("network-race", 10)).leaderboard);
    } catch {
      setMessage("Global yarış sıralaması şu anda yüklenemedi.");
    }
  }, [user]);
  leadersLoadRef.current = loadLeaders;

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(BEST_SCORE_KEY)
      .then((value) => {
        const saved = Number(value);
        if (active && Number.isFinite(saved) && saved > 0) {
          bestScoreRef.current = saved;
          setBestScore(saved);
        }
      })
      .catch(() => {
        if (active) setMessage("Kişisel rekor cihazına kaydedilemedi.");
      });
    void loadLeaders();
    return () => {
      active = false;
    };
  }, [loadLeaders]);

  useEffect(() => {
    if (stage !== "countdown") return;
    const timer = setTimeout(() => {
      if (countdown <= 1) {
        startedAtRef.current = Date.now();
        setCountdown(0);
        setStage("racing");
      } else {
        setCountdown((value) => value - 1);
      }
    }, 850);
    return () => clearTimeout(timer);
  }, [countdown, stage]);

  const finishRace = useCallback(
    (reason: FinishReason) => {
      if (stage !== "racing" || finishedRef.current) return;
      finishedRef.current = true;
      const finalDistance = distanceRef.current;
      const playerPlace =
        1 +
        opponentDistancesRef.current.filter(
          (opponent) => opponent > finalDistance,
        ).length;
      const finalScore = Math.floor(scoreRef.current / 10) * 10;
      const durationSeconds = Math.max(
        5,
        Math.floor((Date.now() - startedAtRef.current) / 1000),
      );
      setStage("finished");
      setFinishReason(reason);
      setPlace(playerPlace);
      setScore(finalScore);
      setBoosting(false);
      boostingRef.current = false;
      setScoreMessage("");

      if (finalScore > bestScoreRef.current) {
        bestScoreRef.current = finalScore;
        setBestScore(finalScore);
        AsyncStorage.setItem(BEST_SCORE_KEY, String(finalScore)).catch(() => {
          setMessage(
            "Yeni rekor oynanırken görünüyor ama cihaza kaydedilemedi.",
          );
        });
      }
      if (user && finalScore >= 10 && !savedRef.current) {
        savedRef.current = true;
        void submitNetworkGameScore("network-race", finalScore, durationSeconds)
          .then(async () => {
            setScoreMessage("Puanın global yarış tablosuna kaydedildi.");
            await leadersLoadRef.current();
          })
          .catch(() =>
            setScoreMessage("Yarış bitti ancak global puan kaydedilemedi."),
          );
      } else if (!user) {
        setScoreMessage(
          "Global puan için giriş yap. Kişisel rekorun cihazında kalır.",
        );
      }
    },
    [stage, user],
  );

  useEffect(() => {
    if (stage !== "racing") return;
    const timer = setInterval(() => {
      ticksRef.current++;
      const boosted = boostingRef.current && staminaRef.current > 0;
      staminaRef.current = Math.min(
        100,
        Math.max(0, staminaRef.current + (boosted ? -2.5 : 1.15)),
      );
      const nextDistance = distanceRef.current + (boosted ? 3.8 : 2.8);
      distanceRef.current = nextDistance;

      const nextItems = itemsRef.current
        .map((item) => ({
          ...item,
          progress: item.progress + (boosted ? 0.075 : 0.06),
        }))
        .filter((item) => item.progress < 0.92);
      const passedItems = nextItems.filter(
        (item) => item.progress >= 0.76 && item.progress < 0.84,
      );
      const collided = passedItems.some(
        (item) => item.lane === laneRef.current && item.kind === "barrier",
      );
      const collected = passedItems.filter(
        (item) => item.lane === laneRef.current && item.kind === "energy",
      );
      const passedIds = new Set(passedItems.map((item) => item.id));
      itemsRef.current = nextItems.filter((item) => !passedIds.has(item.id));

      if (ticksRef.current % 10 === 0) scoreRef.current += 10;
      scoreRef.current += collected.length * 10;
      const opponents = [...opponentDistancesRef.current];
      opponents[0] += RACERS[0].pace / 10;
      opponents[1] += RACERS[1].pace / 10;
      opponentDistancesRef.current = opponents;

      if (ticksRef.current % 6 === 0) {
        const spawnLane = Math.floor(Math.random() * LANE_COUNT);
        const kind = Math.random() < 0.22 ? "energy" : "barrier";
        nextItems.push({
          id: nextItemIdRef.current++,
          lane: spawnLane,
          progress: 0,
          kind,
        });
        itemsRef.current = nextItems;
      }

      setItems(itemsRef.current);
      setDistance(nextDistance);
      setStamina(staminaRef.current);
      setScore(scoreRef.current);
      if (collided) {
        finishRace("crash");
      } else if (nextDistance >= FINISH_DISTANCE) {
        finishRace("finish");
      }
    }, 100);
    return () => clearInterval(timer);
  }, [finishRace, stage]);

  const startRace = () => {
    laneRef.current = 1;
    finishedRef.current = false;
    itemsRef.current = [];
    staminaRef.current = 100;
    boostingRef.current = false;
    distanceRef.current = 0;
    scoreRef.current = 0;
    ticksRef.current = 0;
    nextItemIdRef.current = 0;
    opponentDistancesRef.current = [0, 0];
    savedRef.current = false;
    setLane(1);
    setItems([]);
    setStamina(100);
    setBoosting(false);
    setDistance(0);
    setScore(0);
    setPlace(null);
    setFinishReason("finish");
    setCountdown(3);
    setScoreMessage("");
    setMessage("");
    setStage("countdown");
  };

  const moveLane = useCallback(
    (direction: -1 | 1) => {
      if (stage !== "racing") return;
      const nextLane = Math.max(
        0,
        Math.min(LANE_COUNT - 1, laneRef.current + direction),
      );
      laneRef.current = nextLane;
      setLane(nextLane);
    },
    [stage],
  );

  const toggleBoost = (active: boolean) => {
    boostingRef.current = active && staminaRef.current > 0;
    setBoosting(boostingRef.current);
  };

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (stage !== "racing") return;
      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
        event.preventDefault();
        moveLane(-1);
      } else if (
        event.key === "ArrowRight" ||
        event.key.toLowerCase() === "d"
      ) {
        event.preventDefault();
        moveLane(1);
      } else if (event.code === "Space") {
        event.preventDefault();
        toggleBoost(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") toggleBoost(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [moveLane, stage]);

  const finishLabel =
    finishReason === "crash"
      ? "Engelle çarptın"
      : place === 1
        ? "Birincilik! Kıvılcım finişi aldı."
        : `Yarışı ${place}. sırada bitirdin.`;
  const progressPercent = Math.min(
    100,
    Math.round((distance / FINISH_DISTANCE) * 100),
  );
  const opponentProgress = (index: number) =>
    Math.min(
      100,
      Math.round((opponentDistancesRef.current[index] / FINISH_DISTANCE) * 100),
    );

  return (
    <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 760 }}>
        <NetworkHeader
          title="Network Sprint"
          subtitle={
            clubId
              ? "Ağ pistinde kişisel yarış"
              : "Şerit değiştir, enerji topla, finişe yetiş"
          }
          onBack={() => safeBack(router)}
        />
        <NetworkInlineMessage message={message} />

        <NetworkCard style={{ padding: compact ? 14 : 20 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 15,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.accentSoft,
              }}
            >
              <MaterialIcons
                name="electric-bolt"
                size={27}
                color={colors.accent}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{ color: colors.text, fontSize: 21, fontWeight: "900" }}
              >
                Ağ Hattı 01
              </Text>
              <Text style={{ color: colors.muted, marginTop: 3 }}>
                Engelleri aş · kristal topla · deparını koru
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
            <View
              style={{
                flex: 1,
                minHeight: 54,
                justifyContent: "center",
                paddingHorizontal: 12,
                borderRadius: 15,
                backgroundColor: colors.elevated,
              }}
            >
              <Text
                style={{ color: colors.muted, fontSize: 12, fontWeight: "800" }}
              >
                PUAN
              </Text>
              <Text
                style={{ color: colors.text, fontSize: 19, fontWeight: "900" }}
              >
                {score}
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                minHeight: 54,
                justifyContent: "center",
                paddingHorizontal: 12,
                borderRadius: 15,
                backgroundColor: colors.elevated,
              }}
            >
              <Text
                style={{ color: colors.muted, fontSize: 12, fontWeight: "800" }}
              >
                MESAFE
              </Text>
              <Text
                style={{ color: colors.text, fontSize: 19, fontWeight: "900" }}
              >
                {Math.min(FINISH_DISTANCE, Math.floor(distance))} m
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                minHeight: 54,
                justifyContent: "center",
                paddingHorizontal: 12,
                borderRadius: 15,
                backgroundColor: colors.elevated,
              }}
            >
              <Text
                style={{ color: colors.muted, fontSize: 12, fontWeight: "800" }}
              >
                REKOR
              </Text>
              <Text
                style={{
                  color: colors.accent,
                  fontSize: 19,
                  fontWeight: "900",
                }}
              >
                {bestScore}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
            {[...RACERS, { name: "Sen", pace: 0, color: colors.accent }].map(
              (racer, index) => {
                const percent =
                  index === 2 ? progressPercent : opponentProgress(index);
                return (
                  <View key={racer.name} style={{ flex: 1 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.muted,
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        {racer.name}
                      </Text>
                      <Text
                        style={{
                          color: racer.color,
                          fontSize: 12,
                          fontWeight: "900",
                        }}
                      >
                        {percent}%
                      </Text>
                    </View>
                    <View
                      style={{
                        height: 6,
                        overflow: "hidden",
                        borderRadius: 4,
                        backgroundColor: colors.border,
                      }}
                    >
                      <View
                        style={{
                          width: `${percent}%`,
                          height: "100%",
                          borderRadius: 4,
                          backgroundColor: racer.color,
                        }}
                      />
                    </View>
                  </View>
                );
              },
            )}
          </View>

          <View
            accessibilityLabel="Üç şeritli yarış pisti"
            onTouchStart={(event) => {
              touchStartRef.current = {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              };
            }}
            onTouchEnd={(event) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start || stage !== "racing") return;
              const dx = event.nativeEvent.pageX - start.x;
              if (Math.abs(dx) < 24) return;
              moveLane(dx > 0 ? 1 : -1);
            }}
            style={{
              height: trackHeight,
              overflow: "hidden",
              flexDirection: "row",
              borderRadius: 18,
              backgroundColor: trackBackground,
              borderWidth: 1,
              borderColor: colors.border,
              touchAction: "none" as never,
            }}
          >
            {[0, 1, 2].map((trackLane) => (
              <View
                key={trackLane}
                style={{
                  position: "relative",
                  flex: 1,
                  borderRightWidth: trackLane < 2 ? 1 : 0,
                  borderRightColor: "#FFFFFF24",
                }}
              >
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: -10,
                    bottom: -10,
                    borderLeftWidth: 2,
                    borderStyle: "dashed",
                    borderColor: "#FFFFFF24",
                  }}
                />
                {items
                  .filter((item) => item.lane === trackLane)
                  .map((item) => (
                    <View
                      key={item.id}
                      style={{
                        position: "absolute",
                        left: "50%",
                        top: `${Math.min(90, item.progress * 100)}%`,
                        width: item.kind === "energy" ? 30 : "64%",
                        height: item.kind === "energy" ? 30 : 28,
                        marginLeft: item.kind === "energy" ? -15 : "-32%",
                        borderRadius: item.kind === "energy" ? 15 : 9,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor:
                          item.kind === "energy"
                            ? colors.warning
                            : colors.error,
                        shadowColor:
                          item.kind === "energy"
                            ? colors.warning
                            : colors.error,
                        shadowOpacity: 0.45,
                        shadowRadius: 10,
                        elevation: 3,
                      }}
                    >
                      <MaterialIcons
                        name={item.kind === "energy" ? "bolt" : "warning"}
                        size={18}
                        color="#FFFFFF"
                      />
                    </View>
                  ))}
                {stage === "racing" && lane === trackLane ? (
                  <View
                    style={{
                      position: "absolute",
                      left: "50%",
                      bottom: "13%",
                      width: 44,
                      height: 50,
                      marginLeft: -22,
                      borderRadius: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: colors.accent,
                      shadowColor: colors.accent,
                      shadowOpacity: 0.5,
                      shadowRadius: 14,
                      elevation: 5,
                    }}
                  >
                    <MaterialIcons
                      name="directions-run"
                      size={29}
                      color="#FFFFFF"
                    />
                  </View>
                ) : null}
                {stage !== "racing" && trackLane === 1 ? (
                  <View
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: "38%",
                      alignItems: "center",
                      paddingHorizontal: 5,
                    }}
                  >
                    <MaterialIcons
                      name={
                        stage === "countdown"
                          ? "timer"
                          : stage === "finished"
                            ? "emoji-events"
                            : "sports-motorsports"
                      }
                      size={31}
                      color={colors.accentSoft}
                    />
                  </View>
                ) : null}
              </View>
            ))}

            {stage === "countdown" ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  inset: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#0C101A99",
                }}
              >
                <Text
                  accessibilityLiveRegion="polite"
                  style={{ color: "#FFFFFF", fontSize: 56, fontWeight: "900" }}
                >
                  {countdown}
                </Text>
              </View>
            ) : null}
            {stage === "finished" ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  inset: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 20,
                  backgroundColor: "#0C101ACC",
                }}
              >
                <MaterialIcons
                  name={
                    finishReason === "crash"
                      ? "warning"
                      : place === 1
                        ? "emoji-events"
                        : "flag"
                  }
                  size={43}
                  color={
                    finishReason === "crash"
                      ? colors.warning
                      : colors.accentSoft
                  }
                />
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 20,
                    fontWeight: "900",
                    textAlign: "center",
                    marginTop: 8,
                  }}
                >
                  {finishLabel}
                </Text>
                <Text style={{ color: "#E2DDF7", marginTop: 5 }}>
                  {score} puan · {Math.floor(distance)} m
                </Text>
              </View>
            ) : null}
          </View>

          {stage === "racing" ? (
            <>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bir şerit sola geç"
                  onPress={() => moveLane(-1)}
                  disabled={lane === 0}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    borderRadius: 15,
                    backgroundColor: colors.elevated,
                    opacity: lane === 0 ? 0.5 : 1,
                  }}
                >
                  <MaterialIcons
                    name="chevron-left"
                    size={23}
                    color={colors.text}
                  />
                  <Text style={{ color: colors.text, fontWeight: "900" }}>
                    Sol şerit
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bir şerit sağa geç"
                  onPress={() => moveLane(1)}
                  disabled={lane === 2}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    borderRadius: 15,
                    backgroundColor: colors.elevated,
                    opacity: lane === 2 ? 0.5 : 1,
                  }}
                >
                  <Text style={{ color: colors.text, fontWeight: "900" }}>
                    Sağ şerit
                  </Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={23}
                    color={colors.text}
                  />
                </Pressable>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginTop: 13,
                  marginBottom: 6,
                }}
              >
                <Text style={{ color: colors.muted, fontWeight: "800" }}>
                  Depar enerjisi
                </Text>
                <Text
                  style={{
                    color: stamina < 25 ? colors.error : colors.accent,
                    fontWeight: "900",
                  }}
                >
                  {Math.round(stamina)}%
                </Text>
              </View>
              <View
                accessibilityLabel={`Depar enerjisi yüzde ${Math.round(stamina)}`}
                style={{
                  height: 8,
                  overflow: "hidden",
                  borderRadius: 5,
                  backgroundColor: colors.border,
                  marginBottom: 10,
                }}
              >
                <View
                  style={{
                    width: `${stamina}%`,
                    height: "100%",
                    backgroundColor:
                      stamina < 25 ? colors.error : colors.success,
                  }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Depar kullan, basılı tut"
                disabled={stamina <= 0}
                onPressIn={() => toggleBoost(true)}
                onPressOut={() => toggleBoost(false)}
                style={({ pressed }) => ({
                  minHeight: 54,
                  borderRadius: 17,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    stamina <= 0
                      ? colors.border
                      : boosting || pressed
                        ? colors.accent
                        : colors.accentSoft,
                  opacity: stamina <= 0 ? 0.65 : 1,
                })}
              >
                <Text
                  style={{
                    color:
                      stamina <= 0
                        ? colors.muted
                        : boosting
                          ? colors.surface
                          : colors.accent,
                    fontWeight: "900",
                    fontSize: 16,
                  }}
                >
                  DEPAR · BASILI TUT
                </Text>
              </Pressable>
            </>
          ) : null}

          {stage === "ready" || stage === "finished" ? (
            <NetworkButton
              label={stage === "finished" ? "Yeni yarış" : "Yarışı başlat"}
              icon={stage === "finished" ? "replay" : "flag"}
              onPress={startRace}
              style={{ marginTop: 12 }}
            />
          ) : null}
          <Text
            style={{
              color: colors.muted,
              lineHeight: 20,
              marginTop: 10,
              textAlign: "center",
            }}
          >
            {Platform.OS === "web"
              ? "Şerit değiştirmek için ← / →, depar için boşluk tuşunu kullan."
              : "Kaydırarak veya şerit düğmeleriyle yön değiştir. Deparı basılı tut."}
          </Text>
          {scoreMessage ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{
                color: colors.success,
                textAlign: "center",
                lineHeight: 20,
                marginTop: 8,
              }}
            >
              {scoreMessage}
            </Text>
          ) : null}
        </NetworkCard>

        <NetworkCard style={{ marginTop: 14 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <View>
              <Text
                style={{ color: colors.text, fontSize: 19, fontWeight: "900" }}
              >
                Network Sprint sıralaması
              </Text>
              <Text style={{ color: colors.muted, marginTop: 3 }}>
                Toplam puana göre · kişisel rekor {bestScore}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadLeaders()}
              style={{
                minWidth: 42,
                minHeight: 42,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 14,
                backgroundColor: colors.elevated,
              }}
            >
              <MaterialIcons name="refresh" size={20} color={colors.accent} />
            </Pressable>
          </View>
          {!user ? (
            <Text style={{ color: colors.muted, marginTop: 12 }}>
              Global sıralamaya girmek için giriş yap.
            </Text>
          ) : leaders.length ? (
            leaders.map((entry, index) => (
              <View
                key={entry.accountId}
                style={{
                  minHeight: 46,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <Text
                  style={{ color: colors.accent, width: 28, fontWeight: "900" }}
                >
                  #{index + 1}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, color: colors.text, fontWeight: "700" }}
                >
                  {entry.displayName}
                </Text>
                <Text style={{ color: colors.accent, fontWeight: "900" }}>
                  {entry.totalPoints.toLocaleString("tr-TR")} puan
                </Text>
              </View>
            ))
          ) : (
            <Text style={{ color: colors.muted, marginTop: 12 }}>
              Henüz puan yok. İlk finiş çizgisi seni bekliyor.
            </Text>
          )}
        </NetworkCard>
      </View>
    </NetworkScreen>
  );
}
