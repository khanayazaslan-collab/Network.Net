export const PREMIUM_TIERS = ["netter", "networker", "netrunner"] as const;
export type PremiumTier = (typeof PREMIUM_TIERS)[number];
export type PremiumBillingPeriod = "monthly" | "yearly";

export type PremiumFeature =
  | "profile.badge"
  | "profile.gif"
  | "rooms.create"
  | "accounts.anonymous"
  | "support.priority"
  | "rooms.broadcast"
  | "clubs.create"
  | "profile.wall"
  | "theme.custom"
  | "premium.gift"
  | "support.oneToOne"
  | "community.developerClub";

export const PREMIUM_PLANS: ReadonlyArray<{
  tier: PremiumTier;
  level: number;
  title: string;
  monthlyPrice: number;
  yearlyPrice: number;
  yearlyDiscountPercent: number;
  features: ReadonlyArray<{ key: PremiumFeature; label: string }>;
}> = [
  {
    tier: "netter",
    level: 1,
    title: "NETTER",
    monthlyPrice: 40,
    yearlyPrice: 432,
    yearlyDiscountPercent: 10,
    features: [
      { key: "profile.badge", label: "Özel rozet" },
      { key: "profile.gif", label: "GIF profil fotoğrafı ve kapak" },
      { key: "rooms.create", label: "Görüntülü oda kurma" },
      { key: "accounts.anonymous", label: "Anonim hesap oluşturma" },
      { key: "support.priority", label: "Öncelikli destek" },
    ],
  },
  {
    tier: "networker",
    level: 2,
    title: "NETWORKER",
    monthlyPrice: 120,
    yearlyPrice: 1_224,
    yearlyDiscountPercent: 15,
    features: [
      { key: "profile.badge", label: "Özel rozet" },
      { key: "profile.gif", label: "GIF profil fotoğrafı ve kapak" },
      { key: "rooms.create", label: "Görüntülü oda kurma" },
      { key: "accounts.anonymous", label: "Anonim hesap oluşturma" },
      { key: "support.priority", label: "Premium destek önceliği" },
      { key: "rooms.broadcast", label: "Yayın odası açma" },
      { key: "clubs.create", label: "Kulüp kurma" },
      { key: "profile.wall", label: "Özel duvar yükleme" },
    ],
  },
  {
    tier: "netrunner",
    level: 3,
    title: "NETRUNNER",
    monthlyPrice: 250,
    yearlyPrice: 2_250,
    yearlyDiscountPercent: 25,
    features: [
      { key: "profile.badge", label: "Özel rozet" },
      { key: "profile.gif", label: "GIF profil fotoğrafı ve kapak" },
      { key: "rooms.create", label: "Görüntülü oda kurma" },
      { key: "accounts.anonymous", label: "Anonim hesap oluşturma" },
      { key: "support.priority", label: "Premium destek önceliği" },
      { key: "rooms.broadcast", label: "Yayın odası açma" },
      { key: "clubs.create", label: "Kulüp kurma" },
      { key: "profile.wall", label: "Özel duvar yükleme" },
      { key: "theme.custom", label: "Kişisel tema oluşturma" },
      { key: "premium.gift", label: "Bir kişiye NETTER hediye etme" },
      { key: "support.oneToOne", label: "Bire bir canlı destek" },
      { key: "community.developerClub", label: "Geliştirici fikir kulübü" },
    ],
  },
];

const TIER_RANK: Record<PremiumTier, number> = {
  netter: 1,
  networker: 2,
  netrunner: 3,
};

export function getPremiumPrice(
  tier: PremiumTier,
  period: PremiumBillingPeriod,
): number {
  const plan = PREMIUM_PLANS.find((candidate) => candidate.tier === tier);
  if (!plan) throw new Error("Unknown premium tier");
  return period === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
}

export function tierHasAccess(
  current: PremiumTier | null | undefined,
  required: PremiumTier,
): boolean {
  return current != null && TIER_RANK[current] >= TIER_RANK[required];
}

export function tierHasFeature(
  current: PremiumTier | null | undefined,
  feature: PremiumFeature,
): boolean {
  if (!current) return false;
  const tier = PREMIUM_PLANS.find((plan) => plan.tier === current);
  return Boolean(tier?.features.some((item) => item.key === feature));
}
