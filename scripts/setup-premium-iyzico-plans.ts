import { createHmac, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { PREMIUM_PLANS } from "../shared/premium";

const envPath = path.resolve(process.cwd(), ".env.ngrok");
dotenv.config({ path: envPath, override: true });

const baseUrl = (process.env.IYZICO_BASE_URL ?? "").trim().replace(/\/+$/, "");
const apiKey = process.env.IYZICO_API_KEY?.trim();
const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
if (
  !apiKey ||
  !secretKey ||
  (baseUrl !== "https://api.iyzipay.com" &&
    baseUrl !== "https://sandbox-api.iyzipay.com")
) {
  throw new Error(
    "IYZICO_BASE_URL, IYZICO_API_KEY ve IYZICO_SECRET_KEY .env.ngrok içinde gerekli.",
  );
}
const credentials = {
  apiKey: apiKey!,
  secretKey: secretKey!,
  baseUrl,
};

async function saveValue(key: string, value: string): Promise<void> {
  let content = await readFile(envPath, "utf8");
  const expression = new RegExp(`^${key}=.*$`, "m");
  const line = `${key}=${value}`;
  content = expression.test(content)
    ? content.replace(expression, line)
    : `${content.replace(/\s*$/, "\n")}${line}\n`;
  await writeFile(envPath, content, "utf8");
  process.env[key] = value;
}

async function request(
  method: "GET" | "POST",
  endpoint: string,
  data?: Record<string, unknown>,
): Promise<{
  status?: string;
  errorCode?: string;
  errorMessage?: string;
  data?: Record<string, unknown>;
}> {
  const randomKey = `${Date.now()}${randomBytes(12).toString("hex")}`;
  const body = data === undefined ? "" : JSON.stringify(data);
  const signature = createHmac("sha256", credentials.secretKey)
    .update(`${randomKey}${endpoint}${body}`)
    .digest("hex");
  const auth = `apiKey:${credentials.apiKey}&randomKey:${randomKey}&signature:${signature}`;
  const response = await fetch(`${credentials.baseUrl}${endpoint}`, {
    method,
    headers: {
      Authorization: `IYZWSv2 ${Buffer.from(auth, "utf8").toString("base64")}`,
      "Content-Type": "application/json",
      "x-iyzi-rnd": randomKey,
    },
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const result = (await response.json().catch(() => null)) as {
    status?: string;
    errorCode?: string;
    errorMessage?: string;
    data?: Record<string, unknown>;
  } | null;
  if (!response.ok || result?.status !== "success") {
    throw new Error(
      result?.errorCode || result?.errorMessage || "iyzico_request_failed",
    );
  }
  return result;
}

async function getOrCreateProduct(): Promise<string> {
  const currentRef = process.env.IYZICO_PRODUCT_REF?.trim();
  if (currentRef) {
    try {
      const current = await request(
        "GET",
        `/v2/subscription/products/${encodeURIComponent(currentRef)}`,
      );
      if (current.data?.referenceCode === currentRef) return currentRef;
    } catch {
      // A reference from a different iyzico environment is replaced below.
    }
  }
  const created = await request("POST", "/v2/subscription/products", {
    locale: "tr",
    name: "NETWORK Premium",
    conversationId: `network-premium-${Date.now()}`,
  });
  const ref = created.data?.referenceCode;
  if (typeof ref !== "string" || !ref)
    throw new Error("iyzico product reference missing");
  await saveValue("IYZICO_PRODUCT_REF", ref);
  return ref;
}

async function ensurePlan(
  productRef: string,
  tier: string,
  title: string,
  period: "monthly" | "yearly",
  amount: number,
): Promise<void> {
  const envKey = `IYZICO_PLAN_REF_${tier.toUpperCase()}_${period.toUpperCase()}`;
  const expectedInterval = period === "monthly" ? "MONTHLY" : "YEARLY";
  const currentRef = process.env[envKey]?.trim();
  if (currentRef) {
    try {
      const current = await request(
        "GET",
        `/v2/subscription/pricing-plans/${encodeURIComponent(currentRef)}`,
      );
      const plan = current.data ?? {};
      if (
        Number(plan.price) === amount &&
        plan.currencyCode === "TRY" &&
        plan.paymentInterval === expectedInterval &&
        (plan.paymentIntervalCount == null ||
          Number(plan.paymentIntervalCount) === 1)
      )
        return;
    } catch {
      // Invalid or cross-environment refs are replaced below.
    }
  }
  const created = await request(
    "POST",
    `/v2/subscription/products/${encodeURIComponent(productRef)}/pricing-plans`,
    {
      locale: "tr",
      name: `NETWORK ${title} ${period === "monthly" ? "Aylık" : "Yıllık"}`,
      price: amount,
      currencyCode: "TRY",
      paymentInterval: expectedInterval,
      paymentIntervalCount: 1,
      planPaymentType: "RECURRING",
      conversationId: `network-${tier}-${period}-${Date.now()}`,
    },
  );
  const ref = created.data?.referenceCode;
  if (typeof ref !== "string" || !ref)
    throw new Error(`iyzico plan reference missing: ${envKey}`);
  await saveValue(envKey, ref);
}

const productRef = await getOrCreateProduct();
for (const plan of PREMIUM_PLANS) {
  await ensurePlan(
    productRef,
    plan.tier,
    plan.title,
    "monthly",
    plan.monthlyPrice,
  );
  await ensurePlan(
    productRef,
    plan.tier,
    plan.title,
    "yearly",
    plan.yearlyPrice,
  );
  process.stdout.write(`${plan.title}: aylık ve yıllık planlar doğrulandı.\n`);
}
process.stdout.write("Altı iyzico planı .env.ngrok dosyasına kaydedildi.\n");
