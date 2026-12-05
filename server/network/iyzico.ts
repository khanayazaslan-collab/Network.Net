import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { PremiumBillingPeriod, PremiumTier } from "../../shared/premium";

const PLAN_ENV: Record<PremiumTier, Record<PremiumBillingPeriod, string>> = {
  netter: {
    monthly: "IYZICO_PLAN_REF_NETTER_MONTHLY",
    yearly: "IYZICO_PLAN_REF_NETTER_YEARLY",
  },
  networker: {
    monthly: "IYZICO_PLAN_REF_NETWORKER_MONTHLY",
    yearly: "IYZICO_PLAN_REF_NETWORKER_YEARLY",
  },
  netrunner: {
    monthly: "IYZICO_PLAN_REF_NETRUNNER_MONTHLY",
    yearly: "IYZICO_PLAN_REF_NETRUNNER_YEARLY",
  },
};

export type IyzicoConfig = {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  merchantId: string;
  publicUrl: string;
  plans: Record<PremiumTier, Record<PremiumBillingPeriod, string>>;
};

export type IyzicoApiConfig = Pick<
  IyzicoConfig,
  "baseUrl" | "apiKey" | "secretKey"
>;

export function getIyzicoApiConfig(): IyzicoApiConfig | null {
  const baseUrl = (process.env.IYZICO_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  if (
    !apiKey ||
    !secretKey ||
    (baseUrl !== "https://api.iyzipay.com" &&
      baseUrl !== "https://sandbox-api.iyzipay.com")
  )
    return null;
  return { baseUrl, apiKey, secretKey };
}

export function getIyzicoConfig(): IyzicoConfig | null {
  const api = getIyzicoApiConfig();
  const merchantId = process.env.IYZICO_MERCHANT_ID?.trim();
  const publicUrl = process.env.NETWORK_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (!api || !merchantId || !publicUrl) return null;
  try {
    if (new URL(publicUrl).protocol !== "https:") return null;
  } catch {
    return null;
  }
  const plans = {} as IyzicoConfig["plans"];
  for (const [tier, periods] of Object.entries(PLAN_ENV) as [
    PremiumTier,
    Record<PremiumBillingPeriod, string>,
  ][]) {
    plans[tier] = {
      monthly: process.env[periods.monthly]?.trim() ?? "",
      yearly: process.env[periods.yearly]?.trim() ?? "",
    };
    if (!plans[tier].monthly || !plans[tier].yearly) return null;
  }
  return { ...api, merchantId, publicUrl, plans };
}

type IyzicoResponse = {
  status?: string;
  errorMessage?: string;
  errorCode?: string;
};

export async function iyzicoRequest<T extends IyzicoResponse>(
  config: IyzicoApiConfig,
  method: "GET" | "POST",
  path: string,
  data?: unknown,
): Promise<T> {
  const randomKey = `${Date.now()}${randomBytes(12).toString("hex")}`;
  const body = data === undefined ? "" : JSON.stringify(data);
  const signature = createHmac("sha256", config.secretKey)
    .update(`${randomKey}${path}${body}`)
    .digest("hex");
  const authPayload = `apiKey:${config.apiKey}&randomKey:${randomKey}&signature:${signature}`;
  const response = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `IYZWSv2 ${Buffer.from(authPayload, "utf8").toString("base64")}`,
      "Content-Type": "application/json",
      "x-iyzi-rnd": randomKey,
    },
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = (await response.json().catch(() => null)) as T | null;
  if (!response.ok || !payload || payload.status !== "success") {
    throw new Error(
      payload?.errorCode || payload?.errorMessage || "iyzico_request_failed",
    );
  }
  return payload;
}

export function verifyIyzicoSubscriptionWebhook(
  config: IyzicoConfig,
  event: Record<string, unknown>,
  suppliedSignature: string | undefined,
): boolean {
  if (!suppliedSignature) return false;
  const fields = [
    config.merchantId,
    config.secretKey,
    event.iyziEventType,
    event.subscriptionReferenceCode,
    event.orderReferenceCode,
    event.customerReferenceCode,
  ];
  if (fields.some((item) => typeof item !== "string" || !item)) return false;
  const message = fields.join("");
  const expected = createHmac("sha256", config.secretKey)
    .update(message)
    .digest();
  let received: Buffer;
  try {
    received = Buffer.from(suppliedSignature, "hex");
  } catch {
    return false;
  }
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export const IYZICO_PLAN_ENV = PLAN_ENV;
