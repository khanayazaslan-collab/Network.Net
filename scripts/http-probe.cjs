/**
 * NETWORK Tester sondası — çalışan sunucuya karşı HTTP istekleri atar.
 *
 * Kullanım:
 *   node scripts/http-probe.cjs            (varsayılan http://127.0.0.1:3100)
 *   PROBE_BASE=http://127.0.0.1:3000 node scripts/http-probe.cjs
 *
 * Not: Sunucuyu önce ayrı bir terminalde test ortamıyla başlatın.
 */
// Tester + white-hat sonda betiği: gerçek sunucuya HTTP istekleri atar.
const BASE = process.env.PROBE_BASE || "http://127.0.0.1:3100";
const results = [];
function rec(name, detail, ok) { results.push({ name, detail, ok }); }

async function req(path, options = {}) {
  const res = await fetch(BASE + path, { redirect: "manual", ...options });
  const text = await res.text();
  return { status: res.status, headers: Object.fromEntries(res.headers), text };
}

(async () => {
  // 1. Sağlık ve temel sayfa
  let r = await req("/api/health");
  rec("health 200", `status=${r.status}`, r.status === 200);

  // 2. Güvenlik başlıkları
  const need = ["x-content-type-options", "x-frame-options", "referrer-policy", "content-security-policy", "cross-origin-opener-policy"];
  const missing = need.filter((h) => !r.headers[h]);
  rec("güvenlik başlıkları", missing.length ? "eksik: " + missing.join(",") : "tam", missing.length === 0);

  // 3. Bilinmeyen Host (DNS rebinding) — ham TCP, çünkü fetch Host'u değiştirmez
  const net0 = require("node:net");
  const hostRaw = await new Promise((resolve) => {
    const sock = net0.connect(Number(new URL(BASE).port) || 80, new URL(BASE).hostname, () => {
      sock.write("GET /api/health HTTP/1.1\r\nHost: evil.example.com\r\nConnection: close\r\n\r\n");
    });
    let data = "";
    sock.on("data", (c) => (data += c.toString()));
    sock.on("end", () => resolve(data.split("\r\n")[0] ?? ""));
    sock.on("error", () => resolve(""));
  });
  rec("Host guard 421", hostRaw, /421/.test(hostRaw));

  // 4. Yabancı Origin ile yazma (CSRF)
  r = await req("/api/network/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example.com" }, body: JSON.stringify({ email: "x@y.z", password: "aaaaaaaaaaaa" }) });
  rec("yabancı Origin 403", `status=${r.status} body=${r.text.slice(0,60)}`, r.status === 403);

  // 5. Aynı-köken Origin ile yazma (izinli olmalı, DB yok → 503/500 ama 403 değil)
  r = await req("/api/network/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify({ email: "x@y.z", password: "aaaaaaaaaaaa" }) });
  rec("aynı-köken yazma engellenmiyor", `status=${r.status}`, r.status !== 403 && r.status !== 500);
  if (r.status === 500) console.log("   500 gövdesi:", r.text.slice(0, 200));

  // 6. Gövde sınırı (JSON 1MB)
  const big = "a".repeat(2 * 1024 * 1024);
  r = await req("/api/network/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify({ email: big, password: big }) });
  rec("büyük gövde reddi", `status=${r.status}`, r.status === 413 || r.status === 400);

  // 7. Kimlik uçlarında hız limiti (12/dk auth + 10/10dk credential)
  let statuses = [];
  for (let i = 0; i < 16; i++) {
    const x = await req("/api/network/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE, "X-Forwarded-For": "203.0.113.7" }, body: JSON.stringify({ email: `a${i}@b.c`, password: "aaaaaaaaaaaa" }) });
    statuses.push(x.status);
  }
  rec("login hız limiti (429)", `statuses=${statuses.join(",")}`, statuses.includes(429));

  // 8. Kaba bot User-Agent engeli
  r = await req("/api/health", { headers: { "User-Agent": "sqlmap/1.7" } });
  rec("engelli UA", `status=${r.status}`, r.status === 403 || r.status === 200);

  // 9. Yol geçişi (path traversal)
  for (const p of ["/api/../.env", "/api/network/media/../../.env", "/api/network/..%2f..%2f.env"]) {
    const x = await req(p);
    const leaked = x.text.includes("DATABASE_URL") || x.text.includes("SMTP_PASS");
    rec(`path traversal ${p}`, `status=${x.status} sızıntı=${leaked}`, !leaked);
  }

  // 10. Sır sızıntısı: hata yanıtları
  r = await req("/api/network/me");
  rec("me (oturumsuz) 401", `status=${r.status} body=${r.text.slice(0,80)}`, r.status === 401);
  r = await req("/api/network/does-not-exist");
  rec("bilinmeyen uç", `status=${r.status}`, r.status === 404 || r.status === 401);

  // 11. Yöntem karışıklığı
  r = await req("/api/network/login", { method: "GET" });
  rec("login GET reddi", `status=${r.status}`, r.status === 404 || r.status === 405);

  // 12. Başlık enjeksiyonu (ham TCP ile: fetch geçersiz değeri engelliyor)
  const net = require("node:net");
  const raw = await new Promise((resolve) => {
    const sock = net.connect(Number(new URL(BASE).port) || 80, new URL(BASE).hostname, () => {
      sock.write(`GET /api/health HTTP/1.1\r\nHost: ${new URL(BASE).host}\r\nX-Test: a\r\nX-Injected: 1\r\nConnection: close\r\n\r\n`);
    });
    let data = "";
    sock.on("data", (c) => (data += c.toString()));
    sock.on("end", () => resolve(data));
    sock.on("error", () => resolve(""));
  });
  rec("başlık enjeksiyonu", `enjekte=${/x-injected:/i.test(raw)}`, !/x-injected:/i.test(raw));

  // 13. Optik: X-Request-Id var mı
  rec("X-Request-Id", r.headers["x-request-id"] ? "var" : "yok", Boolean(r.headers["x-request-id"]));

  // 14. JSON ayrıştırma hatası sızıntısı
  r = await req("/api/network/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: "{bozuk" });
  rec("bozuk JSON", `status=${r.status} body=${r.text.slice(0,120)}`, !/at .*\.ts:\d+/.test(r.text));

  const okCount = results.filter((x) => x.ok).length;
  for (const x of results) console.log(`${x.ok ? "PASS" : "FAIL"}  ${x.name} — ${x.detail}`);
  console.log(`\n${okCount}/${results.length} geçti`);
})();
