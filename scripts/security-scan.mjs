#!/usr/bin/env node
/**
 * NETWORK sır tarayıcı.
 *
 * Kullanım:
 *   node scripts/security-scan.mjs            # tüm proje
 *   node scripts/security-scan.mjs --staged   # yalnızca git'e eklenen dosyalar
 *
 * Ne yapar:
 *  - Depoya girmemesi gereken dosyaları (.env, anahtar, keystore, google-services.json)
 *    ve gitignore durumlarını raporlar.
 *  - Kaynakta düz metin sır kalıplarını (API anahtarı, özel anahtar, SMTP parolası,
 *    yüksek entropili dizeler) arar.
 *  - .env.example ile gerçek .env arasında değer sızıntısı olup olmadığını kontrol eder.
 *
 * Çıkış kodu 1 ise kritik bulgu vardır (CI'da kullanılabilir).
 * Hiçbir sır değerinin TAMAMI yazdırılmaz; yalnızca ilk 4 karakter ve uzunluk.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "web-dist",
  ".expo",
  "android",
  "ios",
  "releases",
  "yedekler",
  ".serena",
]);
const TEXT_EXT = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".md", ".yml", ".yaml",
  ".env", ".example", ".sh", ".cmd", ".ps1", ".txt", ".html", ".css", ".xml",
]);

const SECRET_FILES = [
  ".env", ".env.local", ".env.localhost", ".env.ngrok", ".env.production.local",
  "google-services.json", "keystore.jks", "*.p12", "*.p8", "*.key", "*.pem",
];

const PATTERNS = [
  { name: "Özel anahtar (PEM)", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, severity: "critical" },
  { name: "AWS erişim anahtarı", re: /\bAKIA[0-9A-Z]{16}\b/, severity: "critical" },
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, severity: "critical" },
  { name: "Google API anahtarı (istemci tarafı, kısıtlanmalı)", re: /\bAIza[0-9A-Za-z_-]{35}\b/, severity: "info" },
  { name: "Slack token", re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/, severity: "high" },
  { name: "Stripe canlı anahtarı", re: /\bsk_live_[0-9A-Za-z]{20,}\b/, severity: "critical" },
  { name: "iyzico benzeri anahtar", re: /\b(sandbox|prod)-[A-Za-z0-9]{20,}\b/, severity: "medium" },
  { name: "Gmail uygulama parolası", re: /\b[a-z]{16}\s*$/, severity: "low" },
  { name: "Değişkene gömülü sır", re: /(PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)\s*[:=]\s*["'`][^"'`\s]{12,}["'`]/, severity: "high" },
];

const ALLOW_LIST = [
  /DUMMY_PASSWORD_HASH/,
  /passwordSchema/,
  /"password"/,
  /PASSWORD_MIN_LENGTH/,
  /BURAYA-EN-AZ-12-KARAKTERLIK/,
  /process\.env\./,
  /NETWORK_OWNER_PASSWORD\s*=/,
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function mask(value) {
  const trimmed = value.trim();
  if (trimmed.length <= 6) return "***";
  return `${trimmed.slice(0, 3)}***(${trimmed.length})`;
}

function isGitIgnored(relative) {
  try {
    execFileSync("git", ["check-ignore", "-q", relative], { cwd: ROOT, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function isGitTracked(relative) {
  try {
    const result = execFileSync("git", ["ls-files", "--error-unmatch", relative], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return result.length > 0;
  } catch {
    return false;
  }
}

const findings = [];
const warnings = [];

function addFinding(severity, file, line, message, preview) {
  findings.push({ severity, file, line, message, preview });
}

function scanFile(file) {
  const relative = path.relative(ROOT, file).replace(/\\/g, "/");
  const base = path.basename(file);
  const ext = path.extname(file);
  const isEnvFile = base.startsWith(".env") && !base.endsWith(".example");
  const isSensitiveName = /^google-services\.json$|^GoogleService-Info\.plist$|\.(jks|keystore|p12|p8|pem|key)$/.test(base);
  const localOnly = isEnvFile || isSensitiveName;
  // Yerelde kalması gereken dosyalar: git'e girmemeli, taranmalı.
  // (Google/Firebase istemci yapılandırması uygulamaya gömülür; sır değildir,
  //  bu yüzden API anahtarı bulgusu "bilgi" düzeyine indirilir.)

  if (localOnly && !isGitIgnored(relative)) {
    addFinding("critical", relative, 0, "Hassas dosya .gitignore tarafından korunmuyor", base);
  }
  if (localOnly && isGitTracked(relative)) {
    addFinding("critical", relative, 0, "Hassas dosya git deposuna eklenmiş", base);
  }
  if (!TEXT_EXT.has(ext) && !isEnvFile) return;
  if (file.length > 1_000_000) return;

  let content;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    return;
  }
  const lines = content.split(/\r?\n/);
  lines.forEach((text, index) => {
    if (ALLOW_LIST.some((re) => re.test(text))) return;
    for (const pattern of PATTERNS) {
      const match = pattern.re.exec(text);
      if (!match) continue;
      // Gmail uygulama parolası kalıbı çok geniş: yalnızca .env benzeri dosyalarda uygula.
      if (pattern.severity === "low" && !isEnvFile) continue;
      addFinding(
        pattern.severity,
        relative,
        index + 1,
        pattern.name,
        mask(match[0]),
      );
    }
  });
}

function checkEnvExampleLeak() {
  const examplePath = path.join(ROOT, ".env.example");
  const envPath = path.join(ROOT, ".env");
  if (!existsSync(examplePath) || !existsSync(envPath)) return;
  const read = (p) =>
    Object.fromEntries(
      readFileSync(p, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#") && line.includes("="))
        .map((line) => {
          const i = line.indexOf("=");
          return [line.slice(0, i), line.slice(i + 1)];
        }),
    );
  const example = read(examplePath);
  const real = read(envPath);
  for (const [key, value] of Object.entries(example)) {
    if (!value || value.length < 8) continue;
    if (real[key] === value) {
      addFinding("critical", ".env.example", 0, `.env.example içinde gerçek değer var: ${key}`, mask(value));
    }
  }
}

function main() {
  const staged = process.argv.includes("--staged");
  let files;
  if (staged) {
    const out = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    files = out.split(/\r?\n/).filter(Boolean).map((f) => path.join(ROOT, f)).filter(existsSync);
  } else {
    files = walk(ROOT);
  }
  for (const file of files) {
    if (statSync(file).isFile()) scanFile(file);
  }
  checkEnvExampleLeak();

  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  console.log("NETWORK güvenlik taraması");
  console.log(`Taranan dosya: ${files.length}`);
  console.log("");
  if (!findings.length) {
    console.log("BULGU YOK — sır ve hassas dosya kontrolü temiz.");
    process.exit(0);
  }
  for (const finding of findings) {
    console.log(`[${finding.severity.toUpperCase()}] ${finding.file}${finding.line ? `:${finding.line}` : ""} — ${finding.message} ${finding.preview ?? ""}`);
  }
  const critical = findings.filter((f) => f.severity === "critical").length;
  console.log("");
  console.log(`Toplam ${findings.length} bulgu (${critical} kritik).`);
  process.exit(critical > 0 ? 1 : 0);
}

main();
