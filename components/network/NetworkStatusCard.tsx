import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { getNetworkApiBaseUrl } from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkCard } from "./NetworkUI";

export function NetworkStatusCard({ compact = false }: { compact?: boolean }) {
  const { status, authState, error } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [serverAddress, setServerAddress] = useState("");
  useEffect(() => {
    void getNetworkApiBaseUrl()
      .then((base) => {
        const pageOrigin =
          Platform.OS === "web" && typeof window !== "undefined"
            ? window.location.origin
            : "";
        setServerAddress(base || pageOrigin);
      })
      .catch(() => setServerAddress(""));
  }, []);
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
              ? `Sürüm ${status.version} · ${!status.databaseReady ? "veritabanı bağlantısı yok" : status.initialized ? "veritabanı hazır" : "ilk kurulum bekleniyor"}`
              : "Sunucuya bağlanılamadı."}
      </Text>
      {serverAddress ? (
        <Text
          selectable
          style={{
            color: colors.muted,
            fontSize: 12,
            lineHeight: 17,
            marginTop: 3,
          }}
        >
          Sunucu: {serverAddress}
        </Text>
      ) : null}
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
