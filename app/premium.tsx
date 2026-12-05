import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Modal, Platform, ScrollView, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import {
  NetworkButton,
  NetworkCard,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { networkRequest } from "@/lib/network-api";
import { PREMIUM_PLANS, type PremiumBillingPeriod } from "@shared/premium";

const money = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

export default function PremiumScreen() {
  const router = useRouter();
  const { colors, fontFamily } = useNetworkTheme();
  const { user, refresh } = useNetworkAuth();
  const [period, setPeriod] = useState<PremiumBillingPeriod>("monthly");
  const [checkoutAvailable, setCheckoutAvailable] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [purchase, setPurchase] = useState<{
    tier: (typeof PREMIUM_PLANS)[number]["tier"];
    period: PremiumBillingPeriod;
    status: string;
    expiresAt: string | null;
  } | null>(null);
  const [buyer, setBuyer] = useState({
    tier: "netter" as (typeof PREMIUM_PLANS)[number]["tier"],
    name: "",
    surname: "",
    gsmNumber: "",
    address: "",
    city: "",
    zipCode: "",
  });

  useEffect(() => {
    let mounted = true;
    void networkRequest<{ checkoutAvailable: boolean }>("/premium/plans")
      .then((response) => {
        if (mounted) setCheckoutAvailable(response.checkoutAvailable);
      })
      .catch(() => {
        if (mounted) setCheckoutAvailable(false);
      });
    void networkRequest<{ payment: typeof purchase }>("/premium/me")
      .then((response) => {
        if (mounted) setPurchase(response.payment);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onWindowFocus = () => {
      void refresh();
      void networkRequest<{ payment: typeof purchase }>("/premium/me")
        .then((response) => setPurchase(response.payment))
        .catch(() => undefined);
    };
    window.addEventListener("focus", onWindowFocus);
    return () => window.removeEventListener("focus", onWindowFocus);
  }, [refresh]);

  const startCheckout = async () => {
    setMessage(null);
    setPaymentBusy(true);
    let popup: Window | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined")
      popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    try {
      const response = await networkRequest<{ checkoutUrl: string }>(
        "/premium/checkout",
        {
          method: "POST",
          body: JSON.stringify({
            tier: buyer.tier,
            period,
            name: buyer.name,
            surname: buyer.surname,
            gsmNumber: buyer.gsmNumber,
            address: buyer.address,
            city: buyer.city,
            zipCode: buyer.zipCode,
          }),
        },
      );
      setFormOpen(false);
      setConsent(false);
      if (Platform.OS === "web") {
        if (popup) popup.location.href = response.checkoutUrl;
        else if (typeof window !== "undefined")
          window.location.assign(response.checkoutUrl);
      } else {
        await WebBrowser.openBrowserAsync(response.checkoutUrl);
        await refresh();
        const current = await networkRequest<{ payment: typeof purchase }>(
          "/premium/me",
        );
        setPurchase(current.payment);
      }
    } catch (cause) {
      if (popup) popup.close();
      const code =
        cause instanceof Error ? cause.message : "premium_checkout_failed";
      setMessage(
        code === "premium_payment_not_configured"
          ? "iyzico planları ve mağaza anahtarları sunucuda ayarlı değil."
          : code === "verified_email_required"
            ? "Ödeme için önce e-posta adresini doğrula."
            : code === "premium_already_active"
              ? "Hesabında zaten etkin bir Premium üyeliği var."
              : "Ödeme başlatılamadı. Bilgileri kontrol edip tekrar dene.",
      );
    } finally {
      setPaymentBusy(false);
    }
  };

  const cancelSubscription = () => {
    Alert.alert(
      "Premium aboneliğini iptal et",
      "İptal, sonraki yenilemeyi durdurur. Mevcut erişimin dönem sonuna kadar devam eder.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Aboneliği iptal et",
          style: "destructive",
          onPress: () => {
            setPaymentBusy(true);
            void networkRequest<{ expiresAt: string | null }>(
              "/premium/cancel",
              { method: "POST" },
            )
              .then((response) => {
                setPurchase((current) =>
                  current
                    ? {
                        ...current,
                        status: "canceled",
                        expiresAt: response.expiresAt,
                      }
                    : current,
                );
                setMessage("Aboneliğin yenilenmesi durduruldu.");
              })
              .catch(() =>
                setMessage("Abonelik iptal edilemedi. Daha sonra tekrar dene."),
              )
              .finally(() => setPaymentBusy(false));
          },
        },
      ],
    );
  };

  const selectedPlan = PREMIUM_PLANS.find((plan) => plan.tier === buyer.tier);
  const buyerFormValid = Boolean(
    buyer.name.trim() &&
    buyer.surname.trim() &&
    buyer.gsmNumber.trim() &&
    buyer.address.trim() &&
    buyer.city.trim() &&
    buyer.zipCode.trim() &&
    consent,
  );

  return (
    <NetworkScreen scroll contentStyle={{ paddingBottom: 40 }}>
      <NetworkHeader
        title="NETWORK Premium"
        subtitle="Sana uygun seviyeyi seç"
        onBack={() => router.back()}
      />

      <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
        <NetworkButton
          label="Aylık"
          kind={period === "monthly" ? "primary" : "secondary"}
          onPress={() => setPeriod("monthly")}
          style={{ flex: 1 }}
        />
        <NetworkButton
          label="Yıllık · indirimli"
          kind={period === "yearly" ? "primary" : "secondary"}
          onPress={() => setPeriod("yearly")}
          style={{ flex: 1 }}
        />
      </View>

      {PREMIUM_PLANS.map((plan) => {
        const price =
          period === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
        const selected = user?.premiumTier === plan.tier;
        return (
          <NetworkCard
            key={plan.tier}
            style={{ marginBottom: 14, padding: 18 }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.accentSoft,
                }}
              >
                <MaterialIcons
                  name="workspace-premium"
                  size={24}
                  color={colors.accent}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.text,
                    fontFamily,
                    fontSize: 18,
                    fontWeight: "900",
                  }}
                >
                  {plan.title}
                </Text>
                <Text style={{ color: colors.muted, fontFamily, marginTop: 2 }}>
                  Seviye {plan.level}
                </Text>
              </View>
              {selected ? (
                <Text
                  style={{
                    color: colors.accent,
                    fontFamily,
                    fontWeight: "800",
                  }}
                >
                  Aktif
                </Text>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                gap: 6,
                marginTop: 18,
              }}
            >
              <Text
                style={{
                  color: colors.text,
                  fontFamily,
                  fontSize: 28,
                  fontWeight: "900",
                }}
              >
                {money.format(price)}
              </Text>
              <Text style={{ color: colors.muted, fontFamily }}>
                / {period === "yearly" ? "yıl" : "ay"}
              </Text>
            </View>
            {period === "yearly" ? (
              <Text
                style={{
                  color: colors.accent,
                  fontFamily,
                  marginTop: 3,
                  fontWeight: "700",
                }}
              >
                Yıllık ödemede %{plan.yearlyDiscountPercent} indirim
              </Text>
            ) : null}

            <View style={{ gap: 9, marginTop: 16, marginBottom: 18 }}>
              {plan.features.map((feature) => (
                <View
                  key={feature.key}
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    alignItems: "flex-start",
                  }}
                >
                  <MaterialIcons
                    name="check-circle"
                    size={18}
                    color={colors.accent}
                  />
                  <Text
                    style={{
                      flex: 1,
                      color: colors.text,
                      fontFamily,
                      lineHeight: 22,
                    }}
                  >
                    {feature.label}
                  </Text>
                </View>
              ))}
            </View>

            <NetworkButton
              label={
                selected
                  ? "Mevcut üyeliğin"
                  : checkoutAvailable
                    ? "iyzico ile abone ol"
                    : "Ödeme yapılandırılıyor"
              }
              disabled={selected || !checkoutAvailable}
              kind={selected ? "secondary" : "primary"}
              onPress={() => {
                setBuyer((value) => ({ ...value, tier: plan.tier }));
                setMessage(null);
                setFormOpen(true);
              }}
            />
          </NetworkCard>
        );
      })}

      <NetworkInlineMessage message={message} />
      {purchase?.status === "active" ? (
        <NetworkButton
          label={paymentBusy ? "İşleniyor" : "Aboneliği iptal et"}
          kind="danger"
          loading={paymentBusy}
          onPress={cancelSubscription}
          style={{ marginTop: 12 }}
        />
      ) : purchase?.status === "canceled" ? (
        <Text style={{ color: colors.muted, fontFamily, marginTop: 12 }}>
          Abonelik yenilenmeyecek
          {purchase.expiresAt
            ? ` · erişim sonu ${new Date(purchase.expiresAt).toLocaleDateString("tr-TR")}`
            : "."}
        </Text>
      ) : null}
      <Text
        style={{
          color: colors.muted,
          fontFamily,
          fontSize: 12,
          lineHeight: 18,
          marginTop: 4,
        }}
      >
        Fiyatlar Türk lirasıdır. Abonelik seçilen döneme göre otomatik
        yenilenir; iptal işlemi iyzico üzerinden yapılır.
      </Text>

      <Modal
        visible={formOpen}
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.background,
            paddingTop: 28,
          }}
        >
          <ScrollView
            contentContainerStyle={{ padding: 18, paddingBottom: 36 }}
            keyboardShouldPersistTaps="handled"
          >
            <NetworkHeader
              title="Ödeme bilgileri"
              subtitle={`${selectedPlan?.title ?? "Premium"} · ${money.format(selectedPlan ? (period === "yearly" ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice) : 0)} / ${period === "yearly" ? "yıl" : "ay"}`}
              onBack={() => setFormOpen(false)}
            />
            <Text
              style={{
                color: colors.muted,
                fontFamily,
                lineHeight: 20,
                marginVertical: 12,
              }}
            >
              Fatura bilgileri iyzico'ya gönderilir. Kart bilgilerini NETWORK
              saklamaz.
            </Text>
            <NetworkField
              label="Ad"
              value={buyer.name}
              onChangeText={(name) => setBuyer((v) => ({ ...v, name }))}
              autoCapitalize="words"
            />
            <NetworkField
              label="Soyad"
              value={buyer.surname}
              onChangeText={(surname) => setBuyer((v) => ({ ...v, surname }))}
              autoCapitalize="words"
            />
            <NetworkField
              label="Telefon"
              value={buyer.gsmNumber}
              onChangeText={(gsmNumber) =>
                setBuyer((v) => ({ ...v, gsmNumber }))
              }
              placeholder="+905..."
              keyboardType="phone-pad"
            />
            <NetworkField
              label="Fatura adresi"
              value={buyer.address}
              onChangeText={(address) => setBuyer((v) => ({ ...v, address }))}
              multiline
            />
            <NetworkField
              label="İl"
              value={buyer.city}
              onChangeText={(city) => setBuyer((v) => ({ ...v, city }))}
              autoCapitalize="words"
            />
            <NetworkField
              label="Posta kodu"
              value={buyer.zipCode}
              onChangeText={(zipCode) => setBuyer((v) => ({ ...v, zipCode }))}
              keyboardType="number-pad"
            />
            <NetworkButton
              kind="secondary"
              label={
                consent
                  ? `✓ ${money.format(selectedPlan ? (period === "yearly" ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice) : 0)} / ${period === "yearly" ? "yıl" : "ay"} otomatik yenilemeyi onayladım`
                  : `${money.format(selectedPlan ? (period === "yearly" ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice) : 0)} / ${period === "yearly" ? "yıl" : "ay"} otomatik yenilemeyi onayla`
              }
              onPress={() => setConsent((value) => !value)}
              style={{ marginTop: 8 }}
            />
            <NetworkButton
              label={
                paymentBusy
                  ? "iyzico hazırlanıyor"
                  : "Güvenli ödeme sayfasına geç"
              }
              loading={paymentBusy}
              disabled={!buyerFormValid || paymentBusy || !checkoutAvailable}
              onPress={() => void startCheckout()}
              style={{ marginTop: 10 }}
            />
            {!checkoutAvailable ? (
              <Text
                style={{
                  color: colors.muted,
                  fontFamily,
                  marginTop: 10,
                  textAlign: "center",
                }}
              >
                Sunucuda iyzico anahtarları ve plan referansları ayarlı değil.
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </NetworkScreen>
  );
}
