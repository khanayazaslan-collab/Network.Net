#!/usr/bin/env node
/**
 * NETWORK yedek doğrulama ve çözme.
 *
 * Kullanım:
 *   node scripts/restore.mjs --verify yedekler/network-2026-01-01.sql.enc
 *   node scripts/restore.mjs yedekler/network-2026-01-01.sql.enc
 *
 * --verify  : .sha256 dosyası varsa SHA-256 özetini doğrular.
 * (şifresiz): NETWORK_BACKUP_PASSWORD ile çözer ve .enc olmayan dosyayı yazar.
 * Hiçbir dosya SİLİNMEZ; var olan hedefin üzerine yazmaz.
 */
import {
  createDecipheriv,
  createHash,
  scryptSync,
} from "node:crypto";
import { createReadStream, createWriteStream, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const args = process.argv.slice(2);
const verifyOnly = args.includes("--verify");
const target = args.find((arg) => !arg.startsWith("--"));

function hashOf(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });
}

async function verify(file) {
  const sumFile = `${file}.sha256`;
  if (!existsSync(sumFile)) {
    console.log("! .sha256 dosyası yok — bütünlük doğrulanamadı.");
    return false;
  }
  const expected = readFileSync(sumFile, "utf8").trim().split(/\s+/)[0];
  const actual = await hashOf(file);
  const ok = expected === actual;
  console.log(ok ? "✓ SHA-256 doğru" : "✗ SHA-256 UYUŞMUYOR — yedek bozulmuş olabilir");
  console.log(`  beklenen: ${expected.slice(0, 16)}…`);
  console.log(`  hesaplanan: ${actual.slice(0, 16)}…`);
  return ok;
}

async function decrypt(file) {
  const password = process.env.NETWORK_BACKUP_PASSWORD;
  if (!password) {
    console.error("! NETWORK_BACKUP_PASSWORD gerekli (yedek şifreliyse).");
    process.exit(1);
  }
  const output = file.replace(/\.enc$/, "");
  if (existsSync(output)) {
    console.error(`! ${output} zaten var — üzerine yazılmadı. Önce başka bir adla taşıyın.`);
    process.exit(1);
  }
  const data = readFileSync(file);
  const salt = data.subarray(0, 16);
  const iv = data.subarray(16, 28);
  const tagFile = `${file}.tag`;
  if (!existsSync(tagFile)) {
    console.error("! .tag dosyası yok — GCM doğrulaması yapılamaz.");
    process.exit(1);
  }
  const tag = readFileSync(tagFile);
  const key = scryptSync(password, salt, 32);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const { Readable } = await import("node:stream");
  await pipeline(
    Readable.from(data.subarray(28)),
    decipher,
    createWriteStream(output),
  );
  console.log(`✓ Çözüldü: ${output} (${(statSync(output).size / 1048576).toFixed(2)} MB)`);
}

(async () => {
  if (!target) {
    console.error("Kullanım: node scripts/restore.mjs [--verify] <yedek dosyası>");
    process.exit(1);
  }
  const file = path.resolve(target);
  if (!existsSync(file)) {
    console.error(`! Dosya yok: ${file}`);
    process.exit(1);
  }
  const ok = await verify(file);
  if (verifyOnly) process.exit(ok ? 0 : 1);
  if (!file.endsWith(".enc")) {
    console.log("Şifreli dosya değil (.enc değil) — çözme atlandı.");
    return;
  }
  if (!ok) {
    console.error("! Bütünlük doğrulanamadı; çözme yapılmadı.");
    process.exit(1);
  }
  await decrypt(file);
})();
