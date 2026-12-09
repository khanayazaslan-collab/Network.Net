#!/usr/bin/env node
/**
 * Şema ile veritabanının uyumunu kontrol eder: drizzle/*.sql dosyalarındaki
 * her ALTER TABLE ... ADD COLUMN gerçekten uygulanmış mı?
 *
 * Neden gerekli: eski bir veritabanı kopyasında bazı migration'lar atlanmışsa
 * uygulama çalışır ama ilgili özellik 500/503 verir (ör. kulüp kanalı
 * oluşturma). Bu betik farkı dağıtımdan önce gösterir.
 *
 * Kullanım: DATABASE_URL=... node scripts/check-migrations.mjs
 */
import { readdirSync, readFileSync } from "node:fs";
import mysql from "mysql2/promise";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL gerekli.");
  process.exit(1);
}

const files = readdirSync("drizzle")
  .filter((f) => f.endsWith(".sql"))
  .sort();

const expectations = [];
for (const file of files) {
  const sql = readFileSync(`drizzle/${file}`, "utf8");
  const tableRe = /ALTER TABLE\s+`?(\w+)`?([\s\S]*?);/gi;
  let match;
  while ((match = tableRe.exec(sql))) {
    const [, table, rest] = match;
    const columnRe = /ADD COLUMN\s+`?(\w+)`?/gi;
    let col;
    while ((col = columnRe.exec(rest))) {
      expectations.push({ file, table, column: col[1] });
    }
  }
}

const conn = await mysql.createConnection(url);
let missing = 0;
for (const item of expectations) {
  const [rows] = await conn.query(
    "select 1 from information_schema.columns where table_schema = database() and table_name = ? and column_name = ?",
    [item.table, item.column],
  );
  if (rows.length === 0) {
    missing += 1;
    console.log(`EKSİK  ${item.table}.${item.column}  (${item.file})`);
  }
}
await conn.end();

console.log(
  `\n${expectations.length} kolon beklentisi kontrol edildi, ${missing} eksik.`,
);
process.exit(missing === 0 ? 0 : 1);
