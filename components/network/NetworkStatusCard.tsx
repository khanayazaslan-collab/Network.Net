import { Text, View } from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkCard } from "./NetworkUI";

export function NetworkStatusCard({ compact = false }: { compact?: boolean }) {
  const { status, authState, error } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  if (authState === "loading") return null;
  return (
    <NetworkCard style={{ backgroundColor: colors.elevated }}>
      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
        Sunucu durumu
      </Text>
      <Text
        style={{
          color: colors.muted,
          fontSize: 13,
          lineHeight: 19,
          marginTop: 6,
        }}
      >
        {authState === "unconfigured"
          ? "API adresi henüz yayınlanmadı. Mobil kullanım için Giriş ekranındaki Sunucu bağlantısını ayarla seçeneğinden kalıcı HTTPS adresi eklenmeli."
          : error
            ? error
            : status
              ? `Sürüm ${status.version} · ${status.initialized ? "veritabanı hazır" : "kurulum bekleniyor"}`
              : "Sunucuya bağlanılamadı."}
      </Text>
      {status && !status.mailReady ? (
        <Text
          style={{
            color: colors.warning,
            fontSize: 13,
            lineHeight: 19,
            marginTop: 8,
          }}
        >
          E-posta gönderimi henüz kurulmadı. Normal kayıt ve e-posta ile kurulum
          şu an kapalı. Docka kurucu girişi bunun dışında.
        </Text>
      ) : null}
      {!compact && (
        <View style={{ marginTop: 9 }}>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
            Anonim alan kapalı: gerçek yaş doğrulaması kurulmadı.
          </Text>
          <Text
            style={{
              color: colors.muted,
              fontSize: 13,
              lineHeight: 19,
              marginTop: 3,
            }}
          >
            Odalar, canlı yayın, oyun ve premium özellikler sonraki aşamadır.
          </Text>
        </View>
      )}
    </NetworkCard>
  );
}
