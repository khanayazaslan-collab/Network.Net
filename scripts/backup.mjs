#!/usr/bin/env node
/**
 * NETWORK yedekleme betiği.
 *
 * Kullanım:
 *   node scripts/backup.mjs                 # veritabanı dökümü + depo dosyaları
 *   node scripts/backup.mjs --db-only
 *   node scripts/backup.mjs --files-only
 *   node scripts/backup.mjs --keep 14       # en yeni 14 yedeği tut, eskileri SİLMEZ, listeler
 *
 * Davranış:
 *  - Hedef: NETWORK_BACKUP_DIR (varsayılan ./yedekler)
 *  - Veritabanı: DATABASE_URL ile mysqldump; yoksa atlanır ve uyarı verir.
 *  - Dosyalar: data/storage (şifreli medya) arşivlenir.
 *  - NETWORK_BACKUP_PASSWORD doluysa arşiv AES-256-GCM ile şifrelenir.
 *  - Her yedek için SHA-256 özeti .sha256 dosyasına yazılır (bütünlük doğrulaması).
 *  - Hiçbir eski yedek SİLİNMEZ; --keep yalnızca raporlar.
 */
import { createCipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const ROOT = process.cwd();
const BACKUP_DIR = path.resolve(ROOT, process.env.NETWORK_BACKUP_DIR || "yedekler");
const PASSWORD = process.env.NETWORK_BACKUP_PASSWORD || "";
const DB_ONLY = process.argv.includes("--db-only");
const FILES_ONLY = process.argv.includes("--files-only");
const KEEP_ARG = process.argv.indexOf("--keep");
const KEEP = KEEP_ARG > -1 ? Number(process.argv[KEEP_ARG + 1]) || 0 : 0;

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

async function encryptFile(source, target, password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const out = createWriteStream(target);
  out.write(Buffer.concat([salt, iv]));
  await pipeline(createReadStream(source), cipher, out);
  const tag = cipher.getAuthTag();
  writeFileSync(`${target}.tag`, tag);
  unlinkSync(source);
}

function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });
}

async function finalize(file) {
  const digest = await hashFile(file);
  writeFileSync(`${file}.sha256`, `${digest}  ${path.basename(file)}\n`);
  console.log(`  ✓ ${path.basename(file)} (${(statSync(file).size / 1048576).toFixed(2)} MB)`);
  console.log(`    sha256: ${digest.slice(0, 16)}…`);
}

function dumpDatabase(target) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("  ! DATABASE_URL yok — veritabanı yedeği atlandı.");
    return false;
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    console.log("  ! DATABASE_URL çözümlenemedi — veritabanı yedeği atlandı.");
    return false;
  }
  const args = [
    "-h", parsed.hostname,
    "-P", parsed.port || "3306",
    "-u", decodeURIComponent(parsed.username),
    "--single-transaction",
    "--quick",
    "--routines",
    "--triggers",
    "--default-character-set=utf8mb4",
    decodeURIComponent(parsed.pathname.replace(/^\//, "")) || "network",
  ];
  const result = spawnSync("mysqldump", args, {
    env: { ...process.env, MYSQL_PWD: decodeURIComponent(parsed.password) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0) {
    console.log(`  ! mysqldump çalıştırılamadı (${result.error?.code ?? result.status}).`);
    console.log("    MySQL istemci araçlarını kurun veya yedeği sunucuda alın.");
    return false;
  }
  writeFileSync(target, result.stdout);
  return true;
}

function archiveFiles(target) {
  const dirs = ["data/storage"].filter((d) => existsSync(path.join(ROOT, d)));
  if (!dirs.length) {
    console.log("  ! data/storage bulunamadı — dosya yedeği atlandı.");
    return false;
  }
  const tar = spawnSync("tar", ["-czf", target, ...dirs], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  if (tar.error || tar.status !== 0) {
    console.log("  ! tar çalıştırılamadı (Windows'ta bsdtar gerekir).");
    return false;
  }
  return true;
}

async function main() {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const base = `network-${stamp()}`;
  console.log("NETWORK yedekleme");
  console.log(`Hedef klasör: ${BACKUP_DIR}`);
  console.log(`Şifreleme: ${PASSWORD ? "AÇIK (AES-256-GCM)" : "KAPALI (yalnızca sıkıştırma)"}`);
  console.log("");

  if (!FILES_ONLY) {
    const dbFile = path.join(BACKUP_DIR, `${base}.sql`);
    console.log("Veritabanı dökümü:");
    if (dumpDatabase(dbFile)) {
      if (PASSWORD) {
        const enc = `${dbFile}.enc`;
        await encryptFile(dbFile, enc, PASSWORD);
        await finalize(enc);
      } else {
        await finalize(dbFile);
      }
    }
  }

  if (!DB_ONLY) {
    const fileArchive = path.join(BACKUP_DIR, `${base}-storage.tgz`);
    console.log("Depo dosyaları (şifreli medya):");
    if (archiveFiles(fileArchive)) {
      if (PASSWORD) {
        const enc = `${fileArchive}.enc`;
        await encryptFile(fileArchive, enc, PASSWORD);
        await finalize(enc);
      } else {
        await finalize(fileArchive);
      }
    }
  }

  const all = readdirSync(BACKUP_DIR).filter((f) => f.startsWith("network-"));
  if (KEEP > 0) {
    const groups = new Map();
    for (const file of all) {
      const key = file.split(".")[0];
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    const keys = [...groups.keys()].sort().reverse();
    const old = keys.slice(KEEP);
    if (old.length) {
      console.log("");
      console.log(`--keep ${KEEP}: şu yedekler eski (SİLİNMEDİ, elle silin):`);
      for (const key of old) console.log(`  - ${key}`);
    }
  }
  console.log("");
  console.log("Yedekleme bitti.");
}

main().catch((error) => {
  console.error("Yedekleme başarısız:", error?.message ?? error);
  process.exit(1);
});
