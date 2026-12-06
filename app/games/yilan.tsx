import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { getYilanLeaderboard, submitYilanScore, type YilanLeaderboardEntry } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import Snake3DScene from "@/components/network/Snake3DScene";

const SIZE = 18;
const BEST_SCORE_KEY = "network.games.yilan.best";
type Point = { x: number; y: number };
type Direction = "up" | "down" | "left" | "right";
const DELTAS: Record<Direction, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

function randomFood(snake: Point[], extra: Point[] = []): Point {
  const open: Point[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (![...snake, ...extra].some((point) => point.x === x && point.y === y)) open.push({ x, y });
  return open[Math.floor(Math.random() * open.length)] ?? { x: 0, y: 0 };
}

function Control({ icon, onPress, label, color, background }: { icon: keyof typeof MaterialIcons.glyphMap; onPress: () => void; label: string; color: string; background: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 52, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: background, opacity: pressed ? 0.72 : 1 })}><MaterialIcons name={icon} size={26} color={color} /></Pressable>;
}

export default function YilanGameScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ clubId?: string }>();
  const clubId = Number(params.clubId) || null;
  const { user } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const { width } = useWindowDimensions();
  const boardSize = Math.max(180, Math.min(440, width - 32));
  const cell = boardSize / SIZE;
  const startSnake = useMemo(() => [{ x: 7, y: 9 }, { x: 6, y: 9 }, { x: 5, y: 9 }], []);
  const [snake, setSnake] = useState<Point[]>(startSnake);
  const [food, setFood] = useState<Point>(() => randomFood(startSnake));
  const [bonus, setBonus] = useState<Point | null>(null);
  const [direction, setDirection] = useState<Direction>("right");
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [leaders, setLeaders] = useState<YilanLeaderboardEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const snakeRef = useRef(snake);
  const foodRef = useRef(food);
  const directionRef = useRef<Direction>(direction);
  const scoreRef = useRef(0);
  const bestScoreRef = useRef(0);
  const bonusRef = useRef<Point | null>(null);
  const bonusExpiresRef = useRef(0);
  const foodCountRef = useRef(0);
  const startedAtRef = useRef(0);
  const savedRef = useRef(false);
  const turnLockedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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
    return () => {
      active = false;
    };
  }, []);

  const loadLeaders = useCallback(async () => {
    if (!user) return;
    try { setLeaders((await getYilanLeaderboard(10)).leaderboard); } catch { setMessage("Global puan tablosu yüklenemedi."); }
  }, [user]);
  useFocusEffect(useCallback(() => { void loadLeaders(); }, [loadLeaders]));

  const changeDirection = useCallback((next: Direction) => {
    if (running && !paused && !turnLockedRef.current && next !== OPPOSITE[directionRef.current] && next !== directionRef.current) {
      directionRef.current = next;
      turnLockedRef.current = true;
      setDirection(next);
    }
  }, [paused, running]);

  const finish = useCallback(async () => {
    setRunning(false);
    setPaused(false);
    setOver(true);
    if (!user || scoreRef.current < 10 || savedRef.current) return;
    savedRef.current = true;
    const durationSeconds = Math.max(5, Math.floor((Date.now() - startedAtRef.current) / 1000));
    try {
      await submitYilanScore(scoreRef.current, durationSeconds);
      setMessage("Puanın global sıralamaya kaydedildi.");
      await loadLeaders();
    } catch {
      setMessage("Oyun bitti ancak puan kaydedilemedi. Yeniden oynayıp tekrar deneyebilirsin.");
    }
  }, [loadLeaders, user]);

  const tick = useCallback(() => {
    turnLockedRef.current = false;
    if (bonusRef.current && Date.now() >= bonusExpiresRef.current) {
      bonusRef.current = null;
      setBonus(null);
    }
    const current = snakeRef.current;
    const delta = DELTAS[directionRef.current];
    const head = { x: current[0].x + delta.x, y: current[0].y + delta.y };
    const caughtBonus = bonusRef.current ? same(head, bonusRef.current) : false;
    const ate = same(head, foodRef.current) || caughtBonus;
    const body = ate ? current : current.slice(0, -1);
    if (head.x < 0 || head.x >= SIZE || head.y < 0 || head.y >= SIZE || body.some((part) => same(part, head))) {
      void finish();
      return;
    }
    const nextSnake = [head, ...current.slice(0, ate ? undefined : -1)];
    snakeRef.current = nextSnake;
    setSnake(nextSnake);
    if (same(head, foodRef.current)) {
      foodCountRef.current++;
      const nextFood = randomFood(nextSnake, bonusRef.current ? [bonusRef.current] : []);
      foodRef.current = nextFood;
      setFood(nextFood);
      if (foodCountRef.current % 5 === 0 && !bonusRef.current) {
        const nextBonus = randomFood(nextSnake, [nextFood]);
        bonusRef.current = nextBonus;
        bonusExpiresRef.current = Date.now() + 6_000;
        setBonus(nextBonus);
      }
    }
    if (ate) {
      const nextScore = scoreRef.current + (caughtBonus ? 50 : 10);
      scoreRef.current = nextScore;
      setScore(nextScore);
      if (caughtBonus) {
        bonusRef.current = null;
        setBonus(null);
      }
      if (nextScore > bestScoreRef.current) {
        bestScoreRef.current = nextScore;
        setBestScore(nextScore);
        AsyncStorage.setItem(BEST_SCORE_KEY, String(nextScore)).catch(() => {
          setMessage("Yeni rekor oynanırken görünüyor ama cihaza kaydedilemedi.");
        });
      }
    }
  }, [finish]);

  useEffect(() => {
    if (!running || paused) return;
    const timer = setInterval(tick, Math.max(72, 145 - Math.floor(score / 30)));
    return () => clearInterval(timer);
  }, [paused, running, score, tick]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const map: Record<string, Direction> = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
      const next = map[key];
      if (next && running && !paused) { event.preventDefault(); changeDirection(next); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [changeDirection, paused, running]);

  const start = () => {
    const nextSnake = [{ x: 7, y: 9 }, { x: 6, y: 9 }, { x: 5, y: 9 }];
    const nextFood = randomFood(nextSnake);
    snakeRef.current = nextSnake; foodRef.current = nextFood; bonusRef.current = null; bonusExpiresRef.current = 0; foodCountRef.current = 0; directionRef.current = "right"; scoreRef.current = 0; savedRef.current = false; startedAtRef.current = Date.now(); turnLockedRef.current = false;
    setSnake(nextSnake); setFood(nextFood); setBonus(null); setDirection("right"); setScore(0); setOver(false); setPaused(false); setMessage(null); setRunning(true);
  };

  return <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 760 }}>
      <NetworkHeader title="Yılan 3D" subtitle={clubId ? "Kulüp oyun alanı · kişisel ve global rekor" : "Ağ pistinde yönünü seç, kristalleri yakala"} onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={message} />
      <NetworkCard style={{ alignItems: "center", padding: 14 }}>
        <View style={{ width: "100%", maxWidth: boardSize, flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <View>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 19 }}>{score} puan</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>Kişisel rekor · {bestScore}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text numberOfLines={1} style={{ color: colors.muted, fontWeight: "700", maxWidth: 150 }}>{user ? `Oyuncu: ${user.displayName}` : "Puan kaydı için giriş yap"}</Text>
            {running ? <Pressable accessibilityRole="button" accessibilityLabel={paused ? "Oyunu sürdür" : "Oyunu duraklat"} onPress={() => setPaused((value) => !value)} style={{ minWidth: 92, minHeight: 44, paddingHorizontal: 12, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}><Text style={{ color: colors.text, fontWeight: "800" }}>{paused ? "Sürdür" : "Duraklat"}</Text></Pressable> : null}
          </View>
        </View>
        {Platform.OS === "web" ? (
          <Snake3DScene
            snake={snake}
            food={food}
            bonus={bonus}
            size={boardSize}
            colors={colors}
            onTouchStart={(event) => {
              touchStartRef.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
            }}
            onTouchEnd={(event) => {
              const startPoint = touchStartRef.current;
              touchStartRef.current = null;
              if (!startPoint || !running || paused) return;
              const dx = event.nativeEvent.pageX - startPoint.x;
              const dy = event.nativeEvent.pageY - startPoint.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
              changeDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
            }}
          />
        ) : <View accessibilityLabel="Yılan oyun alanı" onTouchStart={(event) => { touchStartRef.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }} onTouchEnd={(event) => { const startPoint = touchStartRef.current; touchStartRef.current = null; if (!startPoint || !running || paused) return; const dx = event.nativeEvent.pageX - startPoint.x; const dy = event.nativeEvent.pageY - startPoint.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; changeDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up")); }} style={{ width: boardSize, height: boardSize, overflow: "hidden", borderRadius: 14, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, position: "relative", touchAction: "none" as never }}>
          <View pointerEvents="none" accessible={false} style={{ ...({ position: "absolute", inset: 0, flexDirection: "row" } as const) }}>
            {Array.from({ length: SIZE - 1 }, (_, index) => <View key={`grid-v-${index}`} style={{ position: "absolute", left: (index + 1) * cell, top: 0, bottom: 0, width: 1, backgroundColor: colors.border, opacity: 0.22 }} />)}
            {Array.from({ length: SIZE - 1 }, (_, index) => <View key={`grid-h-${index}`} style={{ position: "absolute", top: (index + 1) * cell, left: 0, right: 0, height: 1, backgroundColor: colors.border, opacity: 0.22 }} />)}
          </View>
          {snake.map((part, index) => <View key={`${part.x}-${part.y}-${index}`} style={{ position: "absolute", left: part.x * cell + 1, top: part.y * cell + 1, width: cell - 2, height: cell - 2, borderRadius: Math.max(2, cell * 0.25), backgroundColor: index === 0 ? colors.accent : colors.success }} />)}
          <View style={{ position: "absolute", left: food.x * cell + cell * 0.2, top: food.y * cell + cell * 0.2, width: cell * 0.6, height: cell * 0.6, borderRadius: cell, backgroundColor: colors.error }} />
          {bonus ? <View style={{ position: "absolute", left: bonus.x * cell + cell * 0.2, top: bonus.y * cell + cell * 0.2, width: cell * 0.6, height: cell * 0.6, transform: [{ rotate: "45deg" }], borderRadius: 4, backgroundColor: colors.warning }} /> : null}
          {!running || paused ? <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.background}D9`, padding: 20 }}><Text style={{ color: colors.text, textAlign: "center", fontWeight: "900", fontSize: 19 }}>{paused ? "Oyun duraklatıldı" : over ? "Oyun bitti" : "Hazır olduğunda başla"}</Text><Text style={{ color: colors.muted, textAlign: "center", marginTop: 6 }}>{paused ? "Hazır olduğunda kaldığın yerden devam et." : over ? `Skorun ${score} puan` : "Yemleri topla, gövdene veya duvara çarpma."}</Text><Pressable accessibilityRole="button" onPress={paused ? () => setPaused(false) : start} style={{ marginTop: 14, minHeight: 46, paddingHorizontal: 22, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent }}><Text style={{ color: "white", fontWeight: "900" }}>{paused ? "Sürdür" : over ? "Tekrar oyna" : "Oyuna başla"}</Text></Pressable></View> : null}
        </View>}
        <Text style={{ color: colors.muted, textAlign: "center", marginTop: 10 }}>Yön tuşları / WASD veya kaydırma. Altın kristal +50 puan; 6 saniyede kaybolur.</Text>
        {Platform.OS === "web" && (!running || paused) ? <NetworkButton label={paused ? "Oyunu sürdür" : over ? "Tekrar oyna" : "Oyuna başla"} icon={paused ? "play-arrow" : over ? "replay" : "sports-esports"} onPress={paused ? () => setPaused(false) : start} style={{ width: boardSize, marginTop: 12 }} /> : null}
        <View style={{ alignItems: "center", gap: 5, marginTop: 10 }}>
          <Control icon="keyboard-arrow-up" label="Yukarı" onPress={() => changeDirection("up")} color={colors.text} background={colors.surface} />
          <View style={{ flexDirection: "row", gap: 5 }}><Control icon="keyboard-arrow-left" label="Sola" onPress={() => changeDirection("left")} color={colors.text} background={colors.surface} /><Control icon="keyboard-arrow-down" label="Aşağı" onPress={() => changeDirection("down")} color={colors.text} background={colors.surface} /><Control icon="keyboard-arrow-right" label="Sağa" onPress={() => changeDirection("right")} color={colors.text} background={colors.surface} /></View>
        </View>
      </NetworkCard>
      <NetworkCard style={{ marginTop: 14 }}>
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "900", marginBottom: 8 }}>Global liderlik tablosu · Yılan</Text>
        {!user ? <Text style={{ color: colors.muted }}>Puanları kaydetmek ve sıralamaya girmek için giriş yap.</Text> : leaders.length ? leaders.map((entry, index) => <View key={entry.accountId} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: index ? 1 : 0, borderTopColor: colors.border }}><Text style={{ width: 30, color: colors.accent, fontWeight: "900" }}>#{index + 1}</Text><Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontWeight: "700" }}>{entry.displayName}</Text><Text style={{ color: colors.accent, fontWeight: "900" }}>{entry.totalPoints.toLocaleString("tr-TR")} puan</Text></View>) : <Text style={{ color: colors.muted }}>Henüz liderlik tablosu oluşmadı.</Text>}
      </NetworkCard>
    </View>
  </NetworkScreen>;
}
