export type NetworkConfig = {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  setupKey: string;
  publicUrl: URL | null;
};

function nonEmpty(value: string | undefined): value is string {
  return Boolean(value && value.trim());
}

function readPort(value: string | undefined): number | null {
  if (!value || !/^\d{1,5}$/.test(value.trim())) return null;
  const port = Number(value);
  return port >= 1 && port <= 65_535 ? port : null;
}

export function getNetworkConfig(): NetworkConfig | null {
  const smtpPort = readPort(process.env.SMTP_PORT);
  if (
    !nonEmpty(process.env.SMTP_HOST) ||
    smtpPort === null ||
    !nonEmpty(process.env.SMTP_USER) ||
    !nonEmpty(process.env.SMTP_PASS) ||
    !nonEmpty(process.env.SMTP_FROM)
  ) {
    return null;
  }

  let publicUrl: URL | null = null;
  if (nonEmpty(process.env.NETWORK_PUBLIC_URL)) {
    try {
      const candidate = new URL(process.env.NETWORK_PUBLIC_URL);
      if (candidate.protocol === "https:") publicUrl = candidate;
    } catch {
      publicUrl = null;
    }
  }

  return {
    smtpHost: process.env.SMTP_HOST!.trim(),
    smtpPort,
    smtpUser: process.env.SMTP_USER!.trim(),
    smtpPass: process.env.SMTP_PASS!,
    smtpFrom: process.env.SMTP_FROM!.trim(),
    setupKey: process.env.NETWORK_SETUP_KEY ?? "",
    publicUrl,
  };
}

export function isMailReady(): boolean {
  const smtpPort = readPort(process.env.SMTP_PORT);
  return Boolean(
    nonEmpty(process.env.SMTP_HOST) &&
    smtpPort !== null &&
    nonEmpty(process.env.SMTP_USER) &&
    nonEmpty(process.env.SMTP_PASS) &&
    nonEmpty(process.env.SMTP_FROM) &&
    nonEmpty(process.env.NETWORK_EMAIL_CODE_SECRET) &&
    process.env.NETWORK_EMAIL_CODE_SECRET!.length >= 32,
  );
}

/**
 * Media is always available: Manus Forge storage when configured, otherwise
 * the encrypted local-disk fallback in server/storage.ts.
 */
export function isMediaReady(): boolean {
  return true;
}

export function buildMailLink(
  kind: "verify" | "reset",
  token: string,
): string | null {
  const config = getNetworkConfig();
  if (!config?.publicUrl) return null;
  const link = new URL(`/auth/${kind}`, config.publicUrl.toString());
  link.searchParams.set(kind === "verify" ? "verify" : "reset", token);
  return link.toString();
}
