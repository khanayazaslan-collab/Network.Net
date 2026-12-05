import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { NetworkButton, NetworkCard, NetworkHeader, NetworkScreen } from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

type Stage = "ready" | "countdown" | "racing" | "finished";
type Racer = { id: string; name: string; color: string; mane: string; rider: string };

const RACERS: Racer[] = [
  { id: "player", name: "Kıvılcım", color: "#A85A34", mane: "#F2B84B", rider: "#5F69D8" },
  { id: "wind", name: "Yel", color: "#454D68", mane: "#DCE4F4", rider: "#25A795" },
  { id: "north", name: "Poyraz", color: "#7A435C", mane: "#E18AA3", rider: "#DA8B30" },
];
const SPRITE = ["...MM..", "..MMMM.", ".RRRMM.", "BBBBBBM", "B.B.B..", "..B.B.."];

function PixelHorse({ racer }: { racer: Racer }) {
  const palette: Record<string, string> = { B: racer.color, M: racer.mane, R: racer.rider };
  return <View accessibilityLabel={`${racer.name} piksel atı`} style={{ width: 42, height: 36, justifyContent: "center" }}>
    {SPRITE.map((row, y) => <View key={`${racer.id}-${y}`} style={{ height: 6, flexDirection: "row" }}>
      {row.split("").map((pixel, x) => <View key={`${racer.id}-${y}-${x}`} style={{ width: 6, height: 6, backgroundColor: palette[pixel] ?? "transparent" }} />)}
    </View>)}
  </View>;
}

function finishTimeLabel(ms: number) {
  return `${(ms / 1000).toFixed(1).replace(".", ",")} sn`;
}

export default function AtYarisiScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { width } = useWindowDimensions();
  const compact = width < 430;
  const [stage, setStage] = useState<Stage>("ready");
  const [countdown, setCountdown] = useState(3);
  const [progress, setProgress] = useState([0, 0, 0]);
  const [stamina, setStamina] = useState(100);
  const [deparing, setDeparing] = useState(false);
  const [place, setPlace] = useState(0);
  const [finishMs, setFinishMs] = useState(0);
  const [bestMs, setBestMs] = useState<number | null>(null);
  const distanceRef = useRef([0, 0, 0]);
  const staminaRef = useRef(100);
  const deparingRef = useRef(false);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (stage !== "countdown") return;
    const timer = setTimeout(() => {
      if (countdown <= 1) {
        startedAtRef.current = Date.now();
        setCountdown(0);
        setStage("racing");
      } else setCountdown((value) => value - 1);
    }, 850);
    return () => clearTimeout(timer);
  }, [countdown, stage]);

  useEffect(() => {
    if (stage !== "racing") return;
    const timer = setInterval(() => {
      const next = [...distanceRef.current];
      const burst = deparingRef.current && staminaRef.current > 0;
      staminaRef.current = Math.max(0, Math.min(100, staminaRef.current + (burst ? -3.8 : 2.1)));
      next[0] += 0.68 + Math.random() * 0.13 + (burst ? 0.42 : 0);
      next[1] += 0.72 + Math.random() * 0.27;
      next[2] += 0.7 + Math.random() * 0.3;
      distanceRef.current = next;
      setProgress(next);
      setStamina(staminaRef.current);
      if (next.some((distance) => distance >= 100)) {
        const result = next.map((distance, index) => ({ index, distance })).sort((a, b) => b.distance - a.distance);
        const playerPlace = result.findIndex((entry) => entry.index === 0) + 1;
        const elapsed = Date.now() - startedAtRef.current;
        setPlace(playerPlace);
        setFinishMs(elapsed);
        setBestMs((current) => current === null || elapsed < current ? elapsed : current);
        setStage("finished");
        deparingRef.current = false;
        setDeparing(false);
      }
    }, 120);
    return () => clearInterval(timer);
  }, [stage]);

  const startRace = () => {
    distanceRef.current = [0, 0, 0];
    staminaRef.current = 100;
    deparingRef.current = false;
    setProgress([0, 0, 0]);
    setStamina(100);
    setDeparing(false);
    setPlace(0);
    setFinishMs(0);
    setCountdown(3);
    setStage("countdown");
  };

  const winner = place === 1 ? "Harika sürdün, kupayı Kıvılcım aldı!" : `Kıvılcım yarışı ${place}. sırada bitirdi.`;

  return <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 760 }}>
      <NetworkHeader title="Piksel Derby" subtitle="Kıvılcım’ın son düzlükteki yarışı" onBack={() => safeBack(router)} />
      <NetworkCard style={{ padding: compact ? 14 : 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="emoji-events" size={28} color={colors.accent} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: "900" }}>Son Düzlük</Text>
            <Text style={{ color: colors.muted, marginTop: 3 }}>Deparını doğru zamanda kullan, finişe önce ulaş.</Text>
          </View>
        </View>

        <View accessibilityLabel="Piksel Derby yarış pisti" style={{ padding: 10, borderRadius: 16, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
          {RACERS.map((racer, index) => <View key={racer.id} style={{ minHeight: 64, justifyContent: "center", paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.surface, overflow: "hidden" }}>
            <View style={{ position: "absolute", left: 8, right: 8, top: 12, height: 40, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, opacity: 0.72 }} />
            <View style={{ position: "absolute", right: 12, top: 0, bottom: 0, width: 8, flexDirection: "row", flexWrap: "wrap", backgroundColor: colors.accentSoft, opacity: 0.9 }} accessibilityLabel="Finiş çizgisi" />
            <View style={{ position: "absolute", left: `${Math.min(82, progress[index] * 0.82)}%`, top: 7, zIndex: 1 }}><PixelHorse racer={racer} /></View>
            <Text numberOfLines={1} style={{ position: "absolute", left: 10, bottom: 3, color: colors.muted, fontSize: 14, fontWeight: "800" }}>{racer.name}{index === 0 ? " · SEN" : ""}</Text>
          </View>)}
        </View>

        <View style={{ minHeight: 72, alignItems: "center", justifyContent: "center", marginTop: 8 }}>
          {stage === "countdown" ? <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontSize: 32, fontWeight: "900" }}>{countdown}</Text> : null}
          {stage === "racing" ? <Text style={{ color: colors.text, fontWeight: "800" }}>Depar enerjisi · %{Math.round(stamina)}</Text> : null}
          {stage === "finished" ? <><Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontSize: 18, fontWeight: "900", textAlign: "center" }}>{winner}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>Liderin finiş zamanı: {finishTimeLabel(finishMs)}{bestMs === finishMs ? " · Oturum rekoru!" : ""}</Text></> : null}
          {stage === "ready" ? <Text style={{ color: colors.muted, fontSize: 16, textAlign: "center" }}>Depar düğmesini basılı tut. Enerjin doldukça yeniden kullanabilirsin.</Text> : null}
        </View>

        {stage === "racing" ? <>
          <View accessibilityLabel={`Depar enerjisi yüzde ${Math.round(stamina)}`} style={{ width: "100%", height: 8, borderRadius: 6, backgroundColor: colors.border, overflow: "hidden", marginBottom: 12 }}><View style={{ width: `${stamina}%`, height: 8, backgroundColor: stamina < 25 ? colors.error : colors.success, borderRadius: 6 }} /></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Depar kullan, basılı tut" disabled={stamina <= 0} onPressIn={() => { deparingRef.current = true; setDeparing(true); }} onPressOut={() => { deparingRef.current = false; setDeparing(false); }} style={({ pressed }) => ({ minHeight: 54, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: stamina <= 0 ? colors.border : deparing || pressed ? colors.accent : colors.accentSoft, opacity: stamina <= 0 ? 0.65 : 1 })}>
            <Text style={{ color: stamina <= 0 ? colors.muted : deparing ? "white" : colors.accent, fontWeight: "900", fontSize: 17 }}>DEPAR · BASILI TUT</Text>
          </Pressable>
        </> : null}
        {stage === "ready" || stage === "finished" ? <NetworkButton label={stage === "finished" ? "Tekrar yarış" : "Yarışı başlat"} icon={stage === "finished" ? "replay" : "flag"} onPress={startRace} style={{ marginTop: 8, alignSelf: "center" }} /> : null}
      </NetworkCard>

      <NetworkCard style={{ marginTop: 14 }}>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900" }}>Oyun fikri notu</Text>
        <Text style={{ color: colors.muted, lineHeight: 22, marginTop: 6 }}>Bu ilk sürüm kısa, tek tuşla oynanan bir yarış denemesidir. Yarış puanları şimdilik yalnızca bu oturumda gösterilir; çevrim içi tabloya gönderilmez.</Text>
      </NetworkCard>
    </View>
  </NetworkScreen>;
}
