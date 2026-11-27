import { useEffect, useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AuthShell } from "@/components/network/AuthShell";
import { NetworkButton, NetworkCard } from "@/components/network/NetworkUI";
import { useNetworkTheme } from "@/lib/network-theme";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type InstallWindow = Window & { networkInstallPrompt?: InstallPrompt | null };

export default function InstallScreen() {
  const { colors } = useNetworkTheme();
  const router = useRouter();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(Platform.OS !== "web");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const browser = window as InstallWindow;
    const display = browser.matchMedia("(display-mode: standalone)");
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      browser.networkInstallPrompt = null;
      setMessage(
        "NETWORK kuruldu. Ana ekranınızdaki NETWORK simgesinden açabilirsiniz.",
      );
    };
    const onPrompt = (event: Event) => {
      event.preventDefault();
      browser.networkInstallPrompt = event as InstallPrompt;
      setPrompt(event as InstallPrompt);
    };
    const onDisplayChanged = () => setInstalled(display.matches);
    setInstalled(display.matches);
    setPrompt(browser.networkInstallPrompt ?? null);
    browser.addEventListener("beforeinstallprompt", onPrompt);
    browser.addEventListener("appinstalled", onInstalled);
    display.addEventListener("change", onDisplayChanged);
    return () => {
      browser.removeEventListener("beforeinstallprompt", onPrompt);
      browser.removeEventListener("appinstalled", onInstalled);
      display.removeEventListener("change", onDisplayChanged);
    };
  }, []);

  const install = async () => {
    if (!prompt) {
      setMessage(
        "Chrome'un sağ üstteki ⋮ menüsünü açın. Uygulamayı yükle veya Ana ekrana ekle seçeneğini seçin. Manus içinde açtıysanız önce Chrome'da açın.",
      );
      return;
    }
    setBusy(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (typeof window !== "undefined")
        (window as InstallWindow).networkInstallPrompt = null;
      setPrompt(null);
      setMessage(
        choice.outcome === "accepted"
          ? "Kurulum isteği kabul edildi. Tamamlandığında ana ekranınızdaki NETWORK simgesini açın."
          : "Kurulum iptal edildi. İstediğiniz zaman Chrome ⋮ menüsünden tekrar yükleyebilirsiniz.",
      );
    } catch {
      setPrompt(null);
      setMessage(
        "Bu tarayıcı kurulum penceresini açamadı. Chrome ⋮ menüsündeki Uygulamayı yükle / Ana ekrana ekle seçeneğini kullanın.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="NETWORK ana ekranında."
      subtitle="Bilgisayar veya ek hesap gerekmiyor. Telefonunuzdan açın, ana ekranınıza ekleyin."
    >
      <NetworkCard>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
            marginBottom: 18,
          }}
        >
          <Image
            source={require("../assets/images/icon.png")}
            accessibilityLabel="NETWORK simgesi"
            style={{ width: 72, height: 72, borderRadius: 14 }}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={{ color: colors.text, fontSize: 23, fontWeight: "800" }}
            >
              NETWORK
            </Text>
            <Text style={{ color: colors.muted, fontSize: 14, marginTop: 4 }}>
              Ana ekrana eklenebilen web uygulaması
            </Text>
          </View>
        </View>
        <NetworkButton
          label={installed ? "Uygulamayı aç" : "Ana ekrana yükle"}
          icon={installed ? "open-in-new" : "install-mobile"}
          loading={busy}
          onPress={
            installed
              ? () => router.replace("/auth/login")
              : () => {
                  void install();
                }
          }
        />
        {message ? (
          <Text
            accessibilityRole="alert"
            style={{
              color: colors.accent,
              fontSize: 15,
              lineHeight: 23,
              marginTop: 16,
            }}
          >
            {message}
          </Text>
        ) : null}
        {!installed ? (
          <View style={{ marginTop: 20, gap: 13 }}>
            <Text
              style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}
            >
              Pencere açılmazsa üç adım:
            </Text>
            <Text style={{ color: colors.text, fontSize: 16, lineHeight: 24 }}>
              1. Bu sayfayı Android Chrome'da açın.
            </Text>
            <Text style={{ color: colors.text, fontSize: 16, lineHeight: 24 }}>
              2. Sağ üstteki ⋮ menüsüne dokunun.
            </Text>
            <Text style={{ color: colors.text, fontSize: 16, lineHeight: 24 }}>
              3. Uygulamayı yükle veya Ana ekrana ekle → Ekle.
            </Text>
          </View>
        ) : (
          <Text
            style={{
              color: colors.accent,
              fontSize: 15,
              lineHeight: 23,
              marginTop: 16,
            }}
          >
            Uygulama modunda açtınız; yeniden kurmanız gerekmez.
          </Text>
        )}
      </NetworkCard>
      <Text
        style={{
          color: colors.muted,
          fontSize: 14,
          lineHeight: 22,
          marginTop: 16,
        }}
      >
        Bu kurulum APK dosyası değildir; ana ekrana eklenebilen web
        uygulamasıdır (PWA). İnternet bağlantısı gerekir. Telefonunuza otomatik
        kurulum yapılmaz; son onayı siz verirsiniz.
      </Text>
      <NetworkButton
        label="Giriş ekranına git"
        kind="quiet"
        onPress={() => router.replace("/auth/login")}
        style={{ marginTop: 12 }}
      />
      <Text
        style={{
          color: colors.muted,
          fontSize: 14,
          lineHeight: 22,
          marginTop: 8,
        }}
      >
        Docka hesabına güvenli kartta en son belirlediğiniz yeni parolayla giriş
        yapın. Eski kısa parola kullanılmaz.
      </Text>
    </AuthShell>
  );
}
