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
  const link =
    options.kind === "reset"
      ? buildMailLink(options.kind, options.token)
      : null;
  const subject =
    options.kind === "verify"
      ? "NETWORK e-posta doğrulama kodu"
      : "Reset your NETWORK password";
  const action =
    options.kind === "verify"
      ? "verify your email address"
      : "reset your password";
  const expiry = options.kind === "verify" ? "10 dakika" : "1 hour";
  const body = link
    ? [
        `Use this link to ${action} (it expires in ${expiry}):`,
        link,
        "",
        "If you did not request this, you can ignore this email.",
      ].join("\n")
    : options.kind === "verify"
      ? [
          "NETWORK hesabını doğrulamak için bu 6 haneli kodu web sitesine veya uygulamaya gir:",
          "",
          options.token,
          "",
          `Kod ${expiry} içinde sona erer ve yalnızca bir kez kullanılabilir.`,
          "Bu hesabı sen oluşturmadıysan bu e-postayı yok sayabilirsin.",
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
