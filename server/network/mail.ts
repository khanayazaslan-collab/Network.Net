import nodemailer, { type Transporter } from "nodemailer";
import { buildMailLink, getNetworkConfig, isMailReady } from "./config";

let transporter: Transporter | null = null;
let transporterFingerprint = "";

function getTransporter(): Transporter {
  const config = getNetworkConfig();
  if (!config || !isMailReady()) throw new Error("mail_not_ready");
  const fingerprint = [
    config.smtpHost,
    config.smtpPort,
    config.smtpUser,
    config.smtpFrom,
  ].join("\u0000");
  if (!transporter || transporterFingerprint !== fingerprint) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: { user: config.smtpUser, pass: config.smtpPass },
    });
    transporterFingerprint = fingerprint;
  }
  return transporter;
}

async function sendTokenMail(options: {
  to: string;
  token: string;
  kind: "verify" | "reset";
}): Promise<void> {
  const config = getNetworkConfig();
  const link = buildMailLink(options.kind, options.token);
  const subject =
    options.kind === "verify"
      ? "Verify your NETWORK email"
      : "Reset your NETWORK password";
  const action =
    options.kind === "verify"
      ? "verify your email address"
      : "reset your password";
  const expiry = options.kind === "verify" ? "24 hours" : "1 hour";
  const body = link
    ? [
        `Use this link to ${action} (it expires in ${expiry}):`,
        link,
        "",
        "If you did not request this, you can ignore this email.",
      ].join("\n")
    : [
        `Use this one-time code in the NETWORK app to ${action} (it expires in ${expiry}):`,
        options.token,
        "",
        "If you did not request this, you can ignore this email.",
      ].join("\n");

  await getTransporter().sendMail({
    from: config!.smtpFrom,
    to: options.to,
    subject,
    text: body,
  });
}

export async function sendVerificationEmail(
  to: string,
  token: string,
): Promise<void> {
  await sendTokenMail({ to, token, kind: "verify" });
}

export async function sendPasswordResetEmail(
  to: string,
  token: string,
): Promise<void> {
  await sendTokenMail({ to, token, kind: "reset" });
}
