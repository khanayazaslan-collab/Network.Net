import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  NetworkButton,
  NetworkCard,
  NetworkField,
  NetworkHeader,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  connectTabuGameSocket,
  createTabuRoom,
  getTabuRoomTicket,
  joinTabuRoom,
  leaveTabuRoom,
  type TabuRoomState,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import {
  getTabuDeck,
  TABU_CARDS,
  TABU_CATEGORIES,
  type TabuCard,
} from "@shared/game-decks";
import { safeBack } from "@/lib/safe-back";

type LocalStage = "setup" | "handoff" | "card" | "playing" | "summary";
type GameMode = "local" | "online";
type DeckName = "Tümü" | (typeof TABU_CATEGORIES)[number];

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function deckFor(category: DeckName): TabuCard[] {
  return category === "Tümü" ? [...TABU_CARDS] : getTabuDeck(category);
}

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return "Bağlantı kurulamadı. Tekrar deneyin.";
  if (error.message.includes("club_membership_required")) {
    return "Bu kulüp oyununa yalnızca kulüp üyeleri katılabilir.";
  }
  if (error.message.includes("authentication_required")) {
    return "Çevrim içi Tabu için önce hesabınıza giriş yapın.";
  }
  return error.message || "Bağlantı kurulamadı. Tekrar deneyin.";
}

export default function SakinSoyleScreen() {
  const router = useRouter();
  const { clubId: clubIdParam } = useLocalSearchParams<{ clubId?: string }>();
  const clubId = Number(clubIdParam) || null;
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [mode, setMode] = useState<GameMode>(clubId ? "online" : "local");
  const [localStage, setLocalStage] = useState<LocalStage>("setup");
  const [teamNames, setTeamNames] = useState<[string, string]>([
    "Mor Takım",
    "Turkuaz Takım",
  ]);
  const [rounds, setRounds] = useState<1 | 2>(1);
  const [category, setCategory] = useState<DeckName>("Tümü");
  const [cards, setCards] = useState<TabuCard[]>(() =>
    shuffle(deckFor("Tümü")),
  );
  const [cardIndex, setCardIndex] = useState(0);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [clockNow, setClockNow] = useState(Date.now());
  const [roomCode, setRoomCode] = useState("");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [room, setRoom] = useState<TabuRoomState | null>(null);
  const [onlineError, setOnlineError] = useState("");
  const [socketStatus, setSocketStatus] = useState("Bağlantı bekleniyor");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const socketRef = useRef<WebSocket | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(45);
  const localTurn = turnIndex % 2;
  const currentCard = cards[cardIndex] ?? cards[0];
  const localTeamNames: [string, string] = [
    teamNames[0].trim() || "Mor Takım",
    teamNames[1].trim() || "Turkuaz Takım",
  ];
  const localTotalTurns = rounds * 2;

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      socketRef.current?.close();
      const currentRoomId = roomIdRef.current;
      if (currentRoomId)
        void leaveTabuRoom(currentRoomId).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!ticket || !roomId) return;
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    setSocketStatus("Bağlanıyor…");
    void connectTabuGameSocket(ticket)
      .then((socket) => {
        if (!active) {
          socket.close();
          return;
        }
        socketRef.current = socket;
        socket.onopen = () => setSocketStatus("Canlı bağlantı kuruldu");
        socket.onmessage = (event) => {
          try {
            const message = JSON.parse(String(event.data)) as {
              type?: string;
              room?: TabuRoomState;
              error?: string;
            };
            if (
              message.type === "state" &&
              message.room &&
              message.room.id === roomId
            ) {
              setRoom(message.room);
              setOnlineError("");
            } else if (message.type === "error" && message.error) {
              const friendly: Record<string, string> = {
                both_teams_required:
                  "Oyunu başlatmak için iki takımda da oyuncu olmalı.",
                game_host_required: "Oyunu yalnızca oda kurucusu başlatabilir.",
                narrator_only:
                  "Bu turda kartı yalnızca anlatıcı ilerletebilir.",
                game_action_too_fast:
                  "Bir sonraki kart için kısa bir an bekleyin.",
                game_already_started:
                  "Oyun başlamış; bu değişiklik artık yapılamaz.",
              };
              setActionError(
                friendly[message.error] ?? "Oyun hareketi gerçekleştirilemedi.",
              );
            }
          } catch {
            setOnlineError("Oyun sunucusundan geçersiz bir yanıt alındı.");
          }
        };
        socket.onerror = () => setSocketStatus("Bağlantı sorunu");
        socket.onclose = () => {
          socketRef.current = null;
          if (!active) return;
          setSocketStatus("Bağlantı kesildi · yeniden bağlanılıyor");
          reconnectTimer = setTimeout(() => {
            void getTabuRoomTicket(roomId)
              .then((response) => {
                if (active) setTicket(response.ticket);
              })
              .catch((error: unknown) => {
                if (active) {
                  setSocketStatus("Yeniden bağlanılamadı");
                  setOnlineError(errorText(error));
                }
              });
          }, 1200);
        };
      })
      .catch((error: unknown) => {
        if (active) {
          setSocketStatus("Bağlantı kurulamadı");
          setOnlineError(errorText(error));
        }
      });
    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [roomId, ticket]);

  useEffect(() => {
    if (mode !== "local" || localStage !== "playing") return;
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, secondsRef.current - 1);
      secondsRef.current = remaining;
      setSecondsLeft(remaining);
      if (remaining > 0) return;
      if (timerRef.current) clearInterval(timerRef.current);
      if (turnIndex + 1 >= localTotalTurns) {
        setLocalStage("summary");
      } else {
        setTurnIndex((value) => value + 1);
        setLocalStage("handoff");
      }
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [localStage, localTotalTurns, mode, turnIndex]);

  useEffect(() => {
    if (mode !== "online" || room?.stage !== "playing") return;
    const timer = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [mode, room?.stage]);

  const chooseMode = (next: GameMode) => {
    if (roomId) void leaveTabuRoom(roomId).catch(() => undefined);
    socketRef.current?.close();
    socketRef.current = null;
    setMode(next);
    setRoomId(null);
    setTicket(null);
    setRoom(null);
    setOnlineError("");
    setActionError("");
    setLocalStage("setup");
  };

  const startLocalGame = () => {
    setCards(shuffle(deckFor(category)));
    setCardIndex(0);
    setScores([0, 0]);
    setTurnIndex(0);
    secondsRef.current = 45;
    setSecondsLeft(45);
    setLocalStage("handoff");
  };

  const scoreLocalCard = (result: "correct" | "forbidden" | "pass") => {
    if (result !== "pass") {
      setScores((current) => {
        const next: [number, number] = [current[0], current[1]];
        next[localTurn] = Math.max(
          0,
          next[localTurn] + (result === "correct" ? 1 : -1),
        );
        return next;
      });
    }
    if (cardIndex + 1 >= cards.length) {
      setCards(shuffle(deckFor(category)));
      setCardIndex(0);
    } else {
      setCardIndex((index) => index + 1);
    }
  };

  const beginLocalTurn = () => {
    secondsRef.current = 45;
    setSecondsLeft(45);
    setLocalStage("playing");
  };

  const createOnlineRoom = async () => {
    if (!user) {
      setOnlineError("Çevrim içi Tabu için önce hesabınıza giriş yapın.");
      return;
    }
    setBusy(true);
    setOnlineError("");
    try {
      const created = await createTabuRoom({
        mode: clubId ? "club" : "team",
        ...(clubId ? { clubId } : {}),
        rounds,
        category,
      });
      setRoomId(created.room.id);
      setRoomCode(created.room.code);
      setTicket(created.ticket);
    } catch (error) {
      setOnlineError(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const joinOnlineRoom = async () => {
    if (!user) {
      setOnlineError("Çevrim içi Tabu için önce hesabınıza giriş yapın.");
      return;
    }
    setBusy(true);
    setOnlineError("");
    try {
      const joined = await joinTabuRoom(roomCode, "B");
      setRoomId(joined.room.id);
      setRoomCode(joined.room.code);
      setTicket(joined.ticket);
    } catch (error) {
      setOnlineError(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const sendOnline = useCallback((message: Record<string, string>) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      setActionError(
        "Canlı bağlantı hazır değil. Birkaç saniye sonra tekrar deneyin.",
      );
      return;
    }
    setActionError("");
    socketRef.current.send(JSON.stringify(message));
  }, []);

  const closeOnlineRoom = () => {
    if (roomId) void leaveTabuRoom(roomId).catch(() => undefined);
    socketRef.current?.close();
    setRoomId(null);
    setTicket(null);
    setRoom(null);
    setOnlineError("");
    setActionError("");
  };

  const startOnlineMatch = () => sendOnline({ type: "start" });
  const changeOnlineTeam = (team: "A" | "B") =>
    sendOnline({ type: "team", team });
  const nextOnlineCard = (result: "correct" | "forbidden" | "pass") =>
    sendOnline({ type: "card", result });

  const actionStyle = (background: string) => ({
    minHeight: 52,
    flex: 1,
    borderRadius: 16,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 8,
    backgroundColor: background,
  });
  const deckSelector = (
    <View style={{ marginTop: 16 }}>
      <Text
        style={{
          color: colors.text,
          fontSize: 15,
          fontWeight: "900",
          marginBottom: 8,
        }}
      >
        Deste seç ·{" "}
        {category === "Tümü" ? TABU_CARDS.length : getTabuDeck(category).length}{" "}
        kart
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["Tümü", ...TABU_CATEGORIES] as DeckName[]).map((name) => {
          const selected = name === category;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setCategory(name)}
              style={{
                minHeight: 42,
                paddingHorizontal: 13,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selected ? colors.accent : colors.elevated,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
              }}
            >
              <Text
                style={{
                  color: selected ? colors.surface : colors.text,
                  fontWeight: "800",
                }}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
  const isRoomReady =
    room?.players.some((player) => player.team === "A") &&
    room?.players.some((player) => player.team === "B");
  const currentOnlineTeam = room?.turnTeam === "A" ? "A Takımı" : "B Takımı";
  const onlineCard = room?.card;
  const localWinner =
    scores[0] === scores[1]
      ? "Berabere!"
      : `${localTeamNames[scores[0] > scores[1] ? 0 : 1]} kazandı!`;

  return (
    <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 760 }}>
        <NetworkHeader
          title="Tabu"
          subtitle="150 kart · 5 deste · aynı cihazda veya çevrim içi"
          onBack={() => safeBack(router)}
        />

        <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
          {(
            [
              ["local", "Aynı cihaz", "smartphone"],
              ["online", clubId ? "Kulüp oyunu" : "Çevrim içi", "public"],
            ] as const
          ).map(([value, label, icon]) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === value }}
              onPress={() => chooseMode(value)}
              style={{
                flex: 1,
                minHeight: 50,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                borderRadius: 17,
                backgroundColor:
                  mode === value ? colors.accentSoft : colors.surface,
                borderWidth: 1,
                borderColor: mode === value ? colors.accent : colors.border,
              }}
            >
              <MaterialIcons
                name={icon}
                size={19}
                color={mode === value ? colors.accent : colors.muted}
              />
              <Text
                style={{
                  color: mode === value ? colors.accent : colors.text,
                  fontWeight: "900",
                }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {mode === "local" && localStage === "setup" ? (
          <NetworkCard>
            <Text
              style={{ color: colors.text, fontSize: 22, fontWeight: "900" }}
            >
              İki takım, tek ekran
            </Text>
            <Text
              style={{
                color: colors.muted,
                fontSize: 15,
                lineHeight: 22,
                marginTop: 7,
              }}
            >
              Anlatıcı hedef kelimeyi takımına tarif etsin; yasaklı kelimelerden
              kaçın. Telefonu her turda anlatıcıya verin.
            </Text>
            <NetworkField
              label="Mor takım adı"
              value={teamNames[0]}
              onChangeText={(value) =>
                setTeamNames(([, second]) => [value, second])
              }
              maxLength={24}
            />
            <NetworkField
              label="Turkuaz takım adı"
              value={teamNames[1]}
              onChangeText={(value) =>
                setTeamNames(([first]) => [first, value])
              }
              maxLength={24}
            />
            {deckSelector}
            <Text
              style={{ color: colors.text, fontWeight: "900", marginTop: 16 }}
            >
              Her takımın tur sayısı
            </Text>
            <View style={{ flexDirection: "row", gap: 9, marginTop: 8 }}>
              {([1, 2] as const).map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: rounds === value }}
                  onPress={() => setRounds(value)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 15,
                    backgroundColor:
                      rounds === value ? colors.accent : colors.elevated,
                  }}
                >
                  <Text
                    style={{
                      color: rounds === value ? colors.surface : colors.text,
                      fontWeight: "900",
                    }}
                  >
                    {value} tur · {value * 45} sn
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text
              style={{ color: colors.muted, lineHeight: 20, marginTop: 12 }}
            >
              Doğru +1 · Yasaklı kelime −1 · Pas 0. Puan sıfırın altına inmez.
            </Text>
            <Text style={{ color: colors.muted, lineHeight: 19, marginTop: 6 }}>
              Aynı cihazdaki maçlar yerel kalır; global Tabu tablosu çevrim içi
              oda sonuçlarını kaydeder.
            </Text>
            <NetworkButton
              label="Oyunu kur"
              icon="play-arrow"
              onPress={startLocalGame}
              style={{ marginTop: 16 }}
            />
          </NetworkCard>
        ) : null}

        {mode === "local" && localStage === "handoff" ? (
          <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <MaterialIcons name="swap-horiz" size={40} color={colors.accent} />
            <Text
              style={{
                color: colors.text,
                fontSize: 23,
                fontWeight: "900",
                marginTop: 8,
              }}
            >
              {localTeamNames[localTurn]} sırası
            </Text>
            <Text
              style={{
                color: colors.muted,
                textAlign: "center",
                lineHeight: 22,
                marginTop: 7,
              }}
            >
              Anlatıcı telefonu alsın. Kartı yalnızca anlatıcıya gösterin.
            </Text>
            <NetworkButton
              label="Kartı aç"
              icon="visibility"
              onPress={() => setLocalStage("card")}
              style={{ marginTop: 16 }}
            />
          </NetworkCard>
        ) : null}

        {mode === "local" &&
        (localStage === "card" || localStage === "playing") ? (
          <>
            <NetworkCard
              style={{ borderColor: colors.accent, borderWidth: 1.5 }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 14,
                    backgroundColor: colors.accentSoft,
                  }}
                >
                  <Text style={{ color: colors.accent, fontWeight: "900" }}>
                    {currentCard.category}
                  </Text>
                </View>
                <Text
                  style={{
                    color: secondsLeft <= 10 ? colors.error : colors.text,
                    fontSize: 20,
                    fontWeight: "900",
                  }}
                >
                  {secondsLeft} sn
                </Text>
              </View>
              <Text
                style={{
                  color: colors.muted,
                  fontSize: 13,
                  fontWeight: "900",
                  marginTop: 18,
                }}
              >
                ANLATICI İÇİN · TAKIMINA GÖSTERME
              </Text>
              <Text
                style={{
                  color: colors.text,
                  fontSize: 32,
                  fontWeight: "900",
                  marginTop: 5,
                }}
              >
                {currentCard.word}
              </Text>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: "900",
                  marginTop: 18,
                  marginBottom: 8,
                }}
              >
                Yasaklı kelimeler
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {currentCard.forbidden.map((word) => (
                  <View
                    key={word}
                    style={{
                      minHeight: 38,
                      justifyContent: "center",
                      paddingHorizontal: 12,
                      borderRadius: 13,
                      backgroundColor: colors.elevated,
                      borderWidth: 1,
                      borderColor: colors.error,
                    }}
                  >
                    <Text style={{ color: colors.error, fontWeight: "800" }}>
                      {word}
                    </Text>
                  </View>
                ))}
              </View>
              {localStage === "card" ? (
                <NetworkButton
                  label="45 saniyeyi başlat"
                  icon="timer"
                  onPress={beginLocalTurn}
                  style={{ marginTop: 18 }}
                />
              ) : (
                <View style={{ flexDirection: "row", gap: 8, marginTop: 18 }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => scoreLocalCard("correct")}
                    style={actionStyle(colors.success)}
                  >
                    <Text style={{ color: colors.surface, fontWeight: "900" }}>
                      Bildiler +1
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => scoreLocalCard("forbidden")}
                    style={actionStyle(colors.error)}
                  >
                    <Text style={{ color: colors.surface, fontWeight: "900" }}>
                      Yasak −1
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => scoreLocalCard("pass")}
                    style={actionStyle(colors.elevated)}
                  >
                    <Text style={{ color: colors.text, fontWeight: "900" }}>
                      Pas
                    </Text>
                  </Pressable>
                </View>
              )}
            </NetworkCard>
            <NetworkCard style={{ marginTop: 12 }}>
              <View
                style={{ flexDirection: "row", justifyContent: "space-around" }}
              >
                {localTeamNames.map((name, index) => (
                  <View key={name} style={{ alignItems: "center", flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.muted, fontWeight: "800" }}
                    >
                      {name}
                    </Text>
                    <Text
                      style={{
                        color:
                          index === localTurn ? colors.accent : colors.text,
                        fontSize: 25,
                        fontWeight: "900",
                      }}
                    >
                      {scores[index]}
                    </Text>
                  </View>
                ))}
              </View>
              {localStage === "playing" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (timerRef.current) clearInterval(timerRef.current);
                    setLocalStage(
                      turnIndex + 1 >= localTotalTurns ? "summary" : "handoff",
                    );
                    if (turnIndex + 1 < localTotalTurns)
                      setTurnIndex((value) => value + 1);
                  }}
                  style={{
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: 6,
                  }}
                >
                  <Text style={{ color: colors.muted, fontWeight: "800" }}>
                    Turu bitir
                  </Text>
                </Pressable>
              ) : null}
            </NetworkCard>
          </>
        ) : null}

        {mode === "local" && localStage === "summary" ? (
          <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <MaterialIcons
              name="emoji-events"
              size={48}
              color={colors.accent}
            />
            <Text
              style={{
                color: colors.text,
                fontSize: 24,
                fontWeight: "900",
                marginTop: 8,
              }}
            >
              {localWinner}
            </Text>
            <Text style={{ color: colors.muted, marginTop: 7 }}>
              {localTeamNames[0]} {scores[0]} · {scores[1]} {localTeamNames[1]}
            </Text>
            <NetworkButton
              label="Yeni oyun kur"
              icon="replay"
              onPress={() => setLocalStage("setup")}
              style={{ marginTop: 18 }}
            />
          </NetworkCard>
        ) : null}

        {mode === "online" && !roomId ? (
          <NetworkCard>
            <Text
              style={{ color: colors.text, fontSize: 22, fontWeight: "900" }}
            >
              {clubId ? "Kulüp Tabusu" : "Canlı takım oyunu"}
            </Text>
            <Text style={{ color: colors.muted, lineHeight: 22, marginTop: 7 }}>
              {clubId
                ? "Kulüp üyeleriyle gerçek zamanlı oda kurun veya oda koduyla katılın."
                : "Oda kurup kodu takım arkadaşlarınla paylaş ya da onların koduyla katıl."}
            </Text>
            {!user ? (
              <Text
                style={{
                  color: colors.warning,
                  fontWeight: "800",
                  marginTop: 14,
                }}
              >
                Çevrim içi oyun için giriş yapmalısın.
              </Text>
            ) : null}
            {deckSelector}
            <Text
              style={{ color: colors.text, fontWeight: "900", marginTop: 18 }}
            >
              Her takımın tur sayısı
            </Text>
            <View style={{ flexDirection: "row", gap: 9, marginTop: 8 }}>
              {([1, 2] as const).map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: rounds === value }}
                  onPress={() => setRounds(value)}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 15,
                    backgroundColor:
                      rounds === value ? colors.accent : colors.elevated,
                  }}
                >
                  <Text
                    style={{
                      color: rounds === value ? colors.surface : colors.text,
                      fontWeight: "900",
                    }}
                  >
                    {value} tur · {value * 45} sn
                  </Text>
                </Pressable>
              ))}
            </View>
            <NetworkButton
              label={clubId ? "Kulüp odası oluştur" : "Yeni oda oluştur"}
              icon="groups"
              disabled={!user}
              loading={busy}
              onPress={() => void createOnlineRoom()}
              style={{ marginTop: 18 }}
            />
            <View
              style={{
                height: 1,
                backgroundColor: colors.border,
                marginVertical: 18,
              }}
            />
            <NetworkField
              label="Oda kodu"
              value={roomCode}
              onChangeText={(value) => setRoomCode(value.toUpperCase())}
              placeholder="8 karakterli kod"
              autoCapitalize="characters"
              maxLength={12}
            />
            <NetworkButton
              label="Odaya katıl"
              icon="login"
              kind="secondary"
              disabled={!user || roomCode.trim().length < 6}
              loading={busy}
              onPress={() => void joinOnlineRoom()}
              style={{ marginTop: 10 }}
            />
            {onlineError ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: colors.error, marginTop: 12, lineHeight: 20 }}
              >
                {onlineError}
              </Text>
            ) : null}
          </NetworkCard>
        ) : null}

        {mode === "online" && roomId && !room ? (
          <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <Text
              style={{ color: colors.text, fontSize: 18, fontWeight: "900" }}
            >
              Oda hazırlanıyor
            </Text>
            <Text style={{ color: colors.muted, marginTop: 8 }}>
              {socketStatus}
            </Text>
            {onlineError ? (
              <Text
                style={{
                  color: colors.error,
                  marginTop: 12,
                  textAlign: "center",
                }}
              >
                {onlineError}
              </Text>
            ) : null}
            <NetworkButton
              label="Odayı kapat"
              kind="quiet"
              onPress={closeOnlineRoom}
              style={{ marginTop: 12 }}
            />
          </NetworkCard>
        ) : null}

        {mode === "online" && room?.stage === "lobby" ? (
          <NetworkCard>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: 21,
                    fontWeight: "900",
                  }}
                >
                  Oda lobisi
                </Text>
                <Text style={{ color: colors.muted, marginTop: 4 }}>
                  {socketStatus}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text
                  style={{
                    color: colors.muted,
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  ODA KODU
                </Text>
                <Text
                  selectable
                  style={{
                    color: colors.accent,
                    fontSize: 24,
                    fontWeight: "900",
                    letterSpacing: 2,
                  }}
                >
                  {room.code}
                </Text>
              </View>
            </View>
            <View style={{ marginTop: 18, flexDirection: "row", gap: 10 }}>
              {(["A", "B"] as const).map((team) => (
                <Pressable
                  key={team}
                  accessibilityRole="button"
                  accessibilityState={{ selected: room.myTeam === team }}
                  onPress={() => changeOnlineTeam(team)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 15,
                    backgroundColor:
                      room.myTeam === team ? colors.accent : colors.elevated,
                  }}
                >
                  <Text
                    style={{
                      color:
                        room.myTeam === team ? colors.surface : colors.text,
                      fontWeight: "900",
                    }}
                  >
                    {team} takımına geç
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text
              style={{ color: colors.text, fontWeight: "900", marginTop: 18 }}
            >
              Oyuncular · {room.players.length}/{room.maxPlayers}
            </Text>
            {room.players.map((player) => (
              <View
                key={player.accountId}
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 9,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <MaterialIcons name="person" size={18} color={colors.muted} />
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, color: colors.text, fontWeight: "700" }}
                >
                  {player.displayName}
                  {player.isHost ? " · kurucu" : ""}
                </Text>
                <Text style={{ color: colors.accent, fontWeight: "900" }}>
                  {player.team} takımı
                </Text>
              </View>
            ))}
            <Text
              style={{ color: colors.muted, lineHeight: 20, marginTop: 10 }}
            >
              {room.rounds} tur · {room.category} destesi · her tur 45 saniye
            </Text>
            {room.isHost ? (
              <NetworkButton
                label="Oyunu başlat"
                icon="play-arrow"
                disabled={!isRoomReady}
                onPress={startOnlineMatch}
                style={{ marginTop: 16 }}
              />
            ) : (
              <Text
                style={{
                  color: colors.muted,
                  marginTop: 16,
                  textAlign: "center",
                }}
              >
                Kurucu iki takım hazır olunca oyunu başlatacak.
              </Text>
            )}
            {actionError ? (
              <Text style={{ color: colors.error, marginTop: 10 }}>
                {actionError}
              </Text>
            ) : null}
            <NetworkButton
              label="Odadan ayrıl"
              kind="quiet"
              onPress={closeOnlineRoom}
              style={{ marginTop: 8 }}
            />
          </NetworkCard>
        ) : null}

        {mode === "online" && room?.stage === "playing" ? (
          <>
            <NetworkCard
              style={{ borderColor: colors.accent, borderWidth: 1.5 }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View>
                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 19,
                      fontWeight: "900",
                    }}
                  >
                    {currentOnlineTeam} sırası
                  </Text>
                  <Text style={{ color: colors.muted, marginTop: 4 }}>
                    Tur {room.turn}/{room.rounds} · {socketStatus}
                  </Text>
                </View>
                <Text
                  style={{
                    color: colors.accent,
                    fontSize: 20,
                    fontWeight: "900",
                  }}
                >
                  {room.deadlineAt
                    ? `${Math.max(0, Math.ceil((room.deadlineAt - clockNow) / 1000))} sn`
                    : "45 sn"}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                {(["A", "B"] as const).map((team) => (
                  <View
                    key={team}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 10,
                      borderRadius: 14,
                      backgroundColor: colors.elevated,
                    }}
                  >
                    <Text style={{ color: colors.muted, fontWeight: "800" }}>
                      {team} takımı
                    </Text>
                    <Text
                      style={{
                        color: colors.accent,
                        fontSize: 22,
                        fontWeight: "900",
                      }}
                    >
                      {room.scores[team]}
                    </Text>
                  </View>
                ))}
              </View>
              {onlineCard ? (
                <>
                  <View
                    style={{
                      alignSelf: "flex-start",
                      marginTop: 16,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <Text style={{ color: colors.accent, fontWeight: "900" }}>
                      {onlineCard.category}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.muted,
                      fontSize: 13,
                      fontWeight: "900",
                      marginTop: 14,
                    }}
                  >
                    YALNIZCA ANLATICI GÖREBİLİR
                  </Text>
                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 32,
                      fontWeight: "900",
                      marginTop: 5,
                    }}
                  >
                    {onlineCard.word}
                  </Text>
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "900",
                      marginTop: 16,
                      marginBottom: 8,
                    }}
                  >
                    Yasaklı kelimeler
                  </Text>
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                  >
                    {onlineCard.forbidden.map((word) => (
                      <View
                        key={word}
                        style={{
                          minHeight: 38,
                          justifyContent: "center",
                          paddingHorizontal: 12,
                          borderRadius: 13,
                          backgroundColor: colors.elevated,
                          borderWidth: 1,
                          borderColor: colors.error,
                        }}
                      >
                        <Text
                          style={{ color: colors.error, fontWeight: "800" }}
                        >
                          {word}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 18 }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => nextOnlineCard("correct")}
                      style={actionStyle(colors.success)}
                    >
                      <Text
                        style={{ color: colors.surface, fontWeight: "900" }}
                      >
                        Bildiler +1
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => nextOnlineCard("forbidden")}
                      style={actionStyle(colors.error)}
                    >
                      <Text
                        style={{ color: colors.surface, fontWeight: "900" }}
                      >
                        Yasak −1
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => nextOnlineCard("pass")}
                      style={actionStyle(colors.elevated)}
                    >
                      <Text style={{ color: colors.text, fontWeight: "900" }}>
                        Pas
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <View style={{ alignItems: "center", paddingVertical: 28 }}>
                  <MaterialIcons
                    name="groups"
                    size={36}
                    color={colors.accent}
                  />
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "900",
                      fontSize: 18,
                      marginTop: 8,
                    }}
                  >
                    Anlatıcı telefonu alsın
                  </Text>
                  <Text
                    style={{
                      color: colors.muted,
                      textAlign: "center",
                      marginTop: 6,
                      lineHeight: 21,
                    }}
                  >
                    Kart yalnızca anlatıcı hesabında görünür. Takımı süre
                    bitmeden kelimeyi bulmaya çalışsın.
                  </Text>
                </View>
              )}
              {actionError ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={{ color: colors.error, marginTop: 10 }}
                >
                  {actionError}
                </Text>
              ) : null}
            </NetworkCard>
          </>
        ) : null}

        {mode === "online" && room?.stage === "finished" ? (
          <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <MaterialIcons
              name="emoji-events"
              size={48}
              color={colors.accent}
            />
            <Text
              style={{
                color: colors.text,
                fontSize: 24,
                fontWeight: "900",
                marginTop: 8,
              }}
            >
              {room.scores.A === room.scores.B
                ? "Berabere!"
                : `${room.scores.A > room.scores.B ? "A" : "B"} takımı kazandı!`}
            </Text>
            <Text style={{ color: colors.muted, marginTop: 8 }}>
              A takımı {room.scores.A} · {room.scores.B} B takımı
            </Text>
            <Text
              style={{
                color:
                  room.scoreSaveState === "saved"
                    ? colors.success
                    : colors.warning,
                marginTop: 10,
                textAlign: "center",
              }}
            >
              {room.scoreSaveState === "saved"
                ? "Sonuç global Tabu puan tablosuna kaydedildi."
                : room.scoreSaveState === "failed"
                  ? "Oyun bitti, ancak global puan kaydı tamamlanamadı."
                  : "Global puan tablosu güncelleniyor…"}
            </Text>
            <NetworkButton
              label="Yeni oda kur"
              icon="replay"
              onPress={closeOnlineRoom}
              style={{ marginTop: 18 }}
            />
          </NetworkCard>
        ) : null}
      </View>
    </NetworkScreen>
  );
}
