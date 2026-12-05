import { z } from "zod";

const siteVerifyResponse = z.object({ success: z.boolean() });

export function turnstileIsConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim());
}

export async function verifyTurnstile(
  token: string | undefined,
): Promise<"disabled" | "verified" | "failed" | "unavailable"> {
  const secret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim();
  // Fail closed in production so missing deployment configuration cannot silently
  // turn off bot protection. Local development remains usable without credentials.
  if (!secret) return process.env.NODE_ENV === "production" ? "unavailable" : "disabled";
  if (!token || token.length > 4096) return "failed";
  const body = new URLSearchParams({ secret, response: token });
  let response: Response;
  try {
    response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return "unavailable";
  }
  if (!response.ok) return "unavailable";
  const parsed = siteVerifyResponse.safeParse(await response.json());
  return parsed.success && parsed.data.success ? "verified" : "failed";
}
