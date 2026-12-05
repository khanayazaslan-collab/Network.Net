import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { NetworkButton, NetworkCard, NetworkField, NetworkHeader, NetworkScreen } from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

type Card = { category: string; question: string; answer: string; forbidden: string[] };
type Stage = "setup" | "handoff" | "card" | "playing" | "summary";

const CARDS: Card[] = [
  { category: "Kampüs", question: "Üniversite öğrencilerinin ortak ilgi alanlarında bir araya geldiği oluşum nedir?", answer: "Kulüp", forbidden: ["topluluk", "öğrenci", "etkinlik", "üye", "üniversite"] },
  { category: "Kampüs", question: "Bir dönemde hangi derslerin hangi gün ve saatte olduğunu gösteren plan nedir?", answer: "Ders programı", forbidden: ["saat", "takvim", "sınıf", "hafta", "çizelge"] },
  { category: "Kampüs", question: "Yeni öğrencilerin kampüsü ve üniversite yaşamını tanıdığı başlangıç programı nedir?", answer: "Oryantasyon", forbidden: ["yeni", "tanışma", "rehber", "başlangıç", "kampüs"] },
  { category: "Kampüs", question: "Ders dışında öğretim üyelerinin öğrencilere destek verdiği görüşme zamanı nedir?", answer: "Ofis saati", forbidden: ["hoca", "öğretmen", "danışma", "oda", "randevu"] },
  { category: "Kampüs", question: "Üniversitelerin düzenlediği, şirket ve öğrencileri bir araya getiren kariyer etkinliği nedir?", answer: "Kariyer fuarı", forbidden: ["iş", "şirket", "stand", "CV", "çalışma"] },
  { category: "Kampüs", question: "Bir öğrencinin başka bir üniversitede dönemlik eğitim aldığı değişim programı nedir?", answer: "Erasmus", forbidden: ["Avrupa", "yurt dışı", "değişim", "öğrenci", "hibe"] },
  { category: "Kampüs", question: "Bir öğrenci projesini jüriye veya sınıfa anlattığı kısa konuşmaya ne denir?", answer: "Sunum", forbidden: ["slayt", "anlatmak", "sahne", "proje", "konuşma"] },
  { category: "Kampüs", question: "Dönem sonunda öğrencinin aldığı dersleri ve notlarını gösteren belge nedir?", answer: "Transkript", forbidden: ["not", "ders", "belge", "ortalama", "karne"] },
  { category: "Bilim", question: "Bitkilerin güneş ışığını kullanarak besin üretme sürecine ne denir?", answer: "Fotosentez", forbidden: ["bitki", "güneş", "ışık", "oksijen", "yaprak"] },
  { category: "Bilim", question: "Suyun sıvı hâlden gaz hâline geçmesine ne denir?", answer: "Buharlaşma", forbidden: ["su", "kaynamak", "gaz", "ısı", "bulut"] },
  { category: "Bilim", question: "Dünya'nın çevresinde dolanan doğal gök cismi nedir?", answer: "Ay", forbidden: ["gece", "uydu", "krater", "Dünya", "gökyüzü"] },
  { category: "Bilim", question: "Canlıların özelliklerini sonraki nesillere aktaran molekülün adı nedir?", answer: "DNA", forbidden: ["gen", "kalıtım", "hücre", "sarmal", "kod"] },
  { category: "Bilim", question: "Bir cismin hareketindeki değişime karşı koyma eğilimi nedir?", answer: "Eylemsizlik", forbidden: ["hareket", "Newton", "kuvvet", "duran", "kütle"] },
  { category: "Bilim", question: "Sesin boşlukta yayılamamasının temel nedeni nedir?", answer: "Maddesel ortam", forbidden: ["hava", "titreşim", "uzay", "dalga", "boşluk"] },
  { category: "Kültür", question: "Türkiye Cumhuriyeti'nin başkenti hangi şehirdir?", answer: "Ankara", forbidden: ["başkent", "Anıtkabir", "şehir", "Meclis", "İç Anadolu"] },
  { category: "Kültür", question: "Mona Lisa tablosunu yapan sanatçı kimdir?", answer: "Leonardo da Vinci", forbidden: ["ressam", "İtalya", "Rönesans", "tablo", "Floransa"] },
  { category: "Kültür", question: "Dünya'nın en büyük okyanusu hangisidir?", answer: "Pasifik", forbidden: ["deniz", "Atlas", "büyük", "Asya", "Amerika"] },
  { category: "Kültür", question: "Bir hikâyede olayları aktaran kişiye veya sese ne denir?", answer: "Anlatıcı", forbidden: ["yazar", "kahraman", "hikâye", "ses", "kişi"] },
  { category: "Dijital", question: "İnternette bir sayfanın adresini yazdığımız kısaltmanın adı nedir?", answer: "URL", forbidden: ["adres", "internet", "bağlantı", "web", "link"] },
  { category: "Dijital", question: "Bir hesabın kim olduğunu doğrulamak için kullanılan gizli dizge nedir?", answer: "Parola", forbidden: ["şifre", "giriş", "gizli", "hesap", "kod"] },
  { category: "Dijital", question: "Bir bilgisayarın ağ üzerindeki sayısal adresi nedir?", answer: "IP adresi", forbidden: ["internet", "ağ", "sayı", "cihaz", "sunucu"] },
  { category: "Dijital", question: "Bir web sayfasını görüntülememizi sağlayan uygulamaya ne denir?", answer: "Tarayıcı", forbidden: ["Chrome", "internet", "site", "arama", "sekme"] },
  { category: "Günlük yaşam", question: "İki kişinin aynı anda karşılıklı konuşmasına ne denir?", answer: "Diyalog", forbidden: ["sohbet", "konuşma", "iki", "karşılıklı", "soru"] },
  { category: "Günlük yaşam", question: "Bir hedefe ulaşmak için önceden hazırlanan adımlar bütününe ne denir?", answer: "Plan", forbidden: ["program", "hedef", "takvim", "hazırlık", "liste"] },
];

function shuffle<T,>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export default function SakinSoyleScreen() {
  const router = useRouter();
  const { clubId } = useLocalSearchParams<{ clubId?: string }>();
  const { colors } = useNetworkTheme();
  const [stage, setStage] = useState<Stage>("setup");
  const [teamNames, setTeamNames] = useState<[string, string]>(["Mor Takım", "Turkuaz Takım"]);
  const [rounds, setRounds] = useState<1 | 2>(1);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [cards, setCards] = useState(() => shuffle(CARDS));
  const [cardIndex, setCardIndex] = useState(0);
  const secondsRef = useRef(45);
  const teamIndex = turnIndex % 2;
  const totalTurns = rounds * 2;
  const card = cards[cardIndex] ?? CARDS[0];
  const displayTeamNames: [string, string] = [teamNames[0].trim() || "Mor Takım", teamNames[1].trim() || "Turkuaz Takım"];
  const currentTeam = displayTeamNames[teamIndex];

  const endTurn = useCallback(() => {
    if (turnIndex + 1 >= totalTurns) setStage("summary");
    else { setTurnIndex((value) => value + 1); setStage("handoff"); }
  }, [totalTurns, turnIndex]);

  useEffect(() => {
    if (stage !== "playing") return;
    const timer = setInterval(() => {
      const next = secondsRef.current - 1;
      secondsRef.current = next;
      setSecondsLeft(next);
      if (next <= 0) {
        clearInterval(timer);
        endTurn();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endTurn, stage]);

  const startGame = () => {
    setScores([0, 0]);
    setTurnIndex(0);
    setSecondsLeft(45);
    secondsRef.current = 45;
    setCards(shuffle(CARDS));
    setCardIndex(0);
    setStage("handoff");
  };

  const showCard = () => setStage("card");
  const startTurn = () => {
    secondsRef.current = 45;
    setSecondsLeft(45);
    setStage("playing");
  };

  const nextCard = () => {
    if (cardIndex >= cards.length - 1) {
      setCards(shuffle(CARDS));
      setCardIndex(0);
    } else setCardIndex((value) => value + 1);
  };

  const scoreCard = (result: "correct" | "forbidden" | "pass") => {
    if (result !== "pass") setScores((current) => {
      const updated: [number, number] = [current[0], current[1]];
      updated[teamIndex] = Math.max(0, updated[teamIndex] + (result === "correct" ? 1 : -1));
      return updated;
    });
    nextCard();
  };

  const resetToSetup = () => {
    setStage("setup");
    setScores([0, 0]);
    setTurnIndex(0);
    setSecondsLeft(45);
    secondsRef.current = 45;
  };

  const winner = scores[0] === scores[1] ? "Berabere!" : `${displayTeamNames[scores[0] > scores[1] ? 0 : 1]} kazandı!`;
  const actionStyle = (background: string) => ({ minHeight: 52, flex: 1, borderRadius: 16, alignItems: "center" as const, justifyContent: "center" as const, paddingHorizontal: 8, backgroundColor: background });

  return <NetworkScreen scroll contentStyle={{ alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 720 }}>
      <NetworkHeader title="Sakın Söyle!" subtitle={clubId ? "Kulüpte aynı cihazda sırayla oynayın" : "Quiz sorusunu anlat, yasaklı kelimeleri kullanma"} onBack={() => safeBack(router)} />

      {stage === "setup" ? <NetworkCard>
        <Text style={{ color: colors.text, fontSize: 21, fontWeight: "900", marginBottom: 6 }}>İki takım, tek anlatıcı</Text>
        <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 23, marginBottom: 16 }}>Karttaki quiz sorusunu takımına okuma. Cevabı, yasaklı kelimeleri kullanmadan anlat; takımın cevabı bulsun.</Text>
        <NetworkField label="1. takım" value={teamNames[0]} onChangeText={(value) => setTeamNames(([_, second]) => [value, second])} maxLength={24} />
        <NetworkField label="2. takım" value={teamNames[1]} onChangeText={(value) => setTeamNames(([first]) => [first, value])} maxLength={24} />
        <Text style={{ color: colors.text, fontWeight: "800", marginTop: 4 }}>Her takımın tur sayısı</Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 8, marginBottom: 12 }}>
          {([1, 2] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: rounds === value }} onPress={() => setRounds(value)} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: rounds === value ? colors.accent : colors.surface, borderWidth: 1, borderColor: colors.border }}><Text style={{ color: rounds === value ? "white" : colors.text, fontWeight: "900" }}>{value} tur · {value * 45} sn</Text></Pressable>)}
        </View>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 14 }}>Doğru cevap +1 puan. Yasaklı kelime −1 puan. Pas geçmek puan değiştirmez. Puan sıfırın altına düşmez.</Text>
        <NetworkButton label="Oyunu kur" icon="groups" onPress={startGame} />
      </NetworkCard> : null}

      {stage === "handoff" ? <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
        <MaterialIcons name="swap-horiz" size={42} color={colors.accent} />
        <Text style={{ color: colors.text, fontSize: 23, fontWeight: "900", textAlign: "center", marginTop: 8 }}>{currentTeam} sırası</Text>
        <Text style={{ color: colors.muted, fontSize: 16, textAlign: "center", lineHeight: 23, marginTop: 8 }}>Anlatıcı telefonu alsın. Kartı yalnızca anlatıcı görecek; hazır olunca açın.</Text>
        <NetworkButton label="Kartı gizlice aç" icon="visibility" onPress={showCard} style={{ marginTop: 16 }} />
      </NetworkCard> : null}

      {stage === "card" || stage === "playing" ? <>
        <NetworkCard style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: colors.accentSoft }}><Text style={{ color: colors.accent, fontWeight: "900" }}>{card.category}</Text></View>
            {stage === "playing" ? <Text accessibilityLiveRegion="polite" style={{ color: secondsLeft <= 10 ? colors.error : colors.text, fontSize: 20, fontWeight: "900" }}>{secondsLeft} sn</Text> : null}
          </View>
          <Text style={{ color: colors.muted, fontSize: 14, fontWeight: "800" }}>ANLATICI İÇİN SORU · TAKIMINA OKUMA</Text>
          <Text style={{ color: colors.text, fontSize: 18, lineHeight: 26, fontWeight: "800", marginTop: 6 }}>{card.question}</Text>
          <View style={{ marginTop: 16, padding: 16, borderRadius: 16, alignItems: "center", backgroundColor: colors.surface }}>
            <Text style={{ color: colors.muted, fontSize: 14, fontWeight: "800" }}>CEVAP</Text>
            <Text style={{ color: colors.accent, fontSize: 28, fontWeight: "900", textAlign: "center", marginTop: 4 }}>{card.answer}</Text>
          </View>
          <Text style={{ color: colors.text, fontWeight: "900", marginTop: 16, marginBottom: 8 }}>Söylemesi yasak</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{card.forbidden.map((word) => <View key={word} style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: "center", borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.error }}><Text style={{ color: colors.error, fontWeight: "800" }}>{word}</Text></View>)}</View>
          {stage === "card" ? <NetworkButton label="45 saniyeyi başlat" icon="timer" onPress={startTurn} style={{ marginTop: 18 }} /> : <View style={{ flexDirection: "row", gap: 8, marginTop: 18 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Doğru bildiler, bir puan al" onPress={() => scoreCard("correct")} style={actionStyle(colors.success)}><Text style={{ color: "white", textAlign: "center", fontWeight: "900" }}>Bildiler +1</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Yasaklı kelime söylendi, bir puan düş" onPress={() => scoreCard("forbidden")} style={actionStyle(colors.error)}><Text style={{ color: "white", textAlign: "center", fontWeight: "900" }}>Yasak −1</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Kartı pas geç" onPress={() => scoreCard("pass")} style={actionStyle(colors.surface)}><Text style={{ color: colors.text, textAlign: "center", fontWeight: "900" }}>Pas</Text></Pressable>
          </View>}
        </NetworkCard>
        <NetworkCard style={{ marginTop: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-around", gap: 10 }}>
            {displayTeamNames.map((name, index) => <View key={index} style={{ alignItems: "center", flex: 1 }}><Text numberOfLines={1} style={{ color: colors.muted, fontWeight: "800" }}>{name}</Text><Text style={{ color: index === teamIndex ? colors.accent : colors.text, fontSize: 24, fontWeight: "900" }}>{scores[index]}</Text></View>)}
          </View>
          {stage === "playing" ? <Pressable accessibilityRole="button" onPress={endTurn} style={{ minHeight: 46, justifyContent: "center", alignItems: "center", marginTop: 8 }}><Text style={{ color: colors.muted, fontWeight: "800" }}>Turu bitir</Text></Pressable> : null}
        </NetworkCard>
      </> : null}

      {stage === "summary" ? <NetworkCard style={{ alignItems: "center", paddingVertical: 28 }}>
        <MaterialIcons name="emoji-events" size={52} color={colors.accent} />
        <Text style={{ color: colors.text, fontSize: 24, fontWeight: "900", marginTop: 8 }}>{winner}</Text>
        <View style={{ width: "100%", flexDirection: "row", gap: 10, marginVertical: 18 }}>
          {displayTeamNames.map((name, index) => <View key={index} style={{ flex: 1, minHeight: 80, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}><Text numberOfLines={1} style={{ color: colors.muted, fontWeight: "800" }}>{name}</Text><Text style={{ color: colors.accent, fontSize: 28, fontWeight: "900" }}>{scores[index]}</Text></View>)}
        </View>
        <NetworkButton label="Yeni oyun kur" icon="replay" onPress={resetToSetup} />
      </NetworkCard> : null}
    </View>
  </NetworkScreen>;
}
