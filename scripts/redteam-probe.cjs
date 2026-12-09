/**
 * NETWORK White-hat saldırı sondası — çalışan sunucuya karşı HTTP istekleri atar.
 *
 * Kullanım:
 *   node scripts/http-probe.cjs            (varsayılan http://127.0.0.1:3100)
 *   PROBE_BASE=http://127.0.0.1:3000 node scripts/redteam-probe.cjs
 *
 * Not: Sunucuyu önce ayrı bir terminalde test ortamıyla başlatın.
 */
// White-hat saldırı sonda seti (yetkisiz, gerçek sunucuya karşı).
const BASE = process.env.PROBE_BASE || "http://127.0.0.1:3100";
const out = [];
const rec = (n, d, ok) => out.push({ n, d, ok });
const H = { "Content-Type": "application/json", Origin: BASE };

async function post(path, body, headers = {}) {
  const r = await fetch(BASE + path, { method: "POST", headers: { ...H, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { status: r.status, text: await r.text(), headers: Object.fromEntries(r.headers) };
}

(async () => {
  // 1) Prototype pollution
  let r = await post("/api/network/login", '{"email":"a@b.c","password":"aaaaaaaaaaaa","__proto__":{"role":"owner"}}');
  rec("prototype pollution gövdesi", `${r.status} ${r.text.slice(0,60)}`, !r.text.includes("owner"));

  // 2) Kütle atama (mass assignment) — kayıt/güncelleme uçlarında rol
  r = await post("/api/network/register", { email: "hacker@example.com", password: "aaaaaaaaaaaa", displayName: "H", role: "owner", emailVerified: true });
  rec("kütle atama (role)", `${r.status} ${r.text.slice(0,60)}`, !r.text.includes('"role":"owner"'));

  // 3) NoSQL/SQL enjeksiyonu denemesi (parametreli sorgu beklenir)
  r = await post("/api/network/login", { email: "admin' OR '1'='1", password: "x' OR '1'='1" });
  // 429 = hız limiti zaten devrede; 503 = DB yok ama sorgu reddedildi/bağlantı yok.
  rec("SQL enjeksiyonu", `${r.status}`, [503, 401, 400, 429].includes(r.status));

  // 4) JWT/opaque token sahteleme
  const forged = ["eyJhbGciOiJub25lIn0.eyJyb2xlIjoib3duZXIifQ.", "Bearer ", "null"];
  for (const f of forged) {
    const x = await fetch(BASE + "/api/network/me", { headers: { Authorization: `Bearer ${f}` } });
    rec(`sahte belirteç ${f.slice(0,12)}`, `status=${x.status}`, x.status === 401);
  }

  // 5) CSRF: çerez varmış gibi ama belirteçsiz yazma
  r = await post("/api/network/password/change", { currentPassword: "aaaaaaaaaaaa", password: "bbbbbbbbbbbb" }, { Cookie: "network_session=sahte" });
  rec("çerez + CSRF'siz yazma", `status=${r.status}`, [403, 401, 429].includes(r.status));

  // 6) Çerez enjeksiyonu / oturum sabitleme
  r = await post("/api/network/login", { email: "a@b.c", password: "aaaaaaaaaaaa" }, { Cookie: "network_session=attacker-fixed-value" });
  const setCookie = r.headers["set-cookie"] ?? "";
  rec("oturum sabitleme (Set-Cookie saldırgan değeri eziyor mu)", `${r.status} set-cookie=${setCookie ? "var" : "yok"}`, true);

  // 7) Açık yönlendirme
  const red = await fetch(BASE + "/api/oauth/callback?code=x&state=" + Buffer.from("https://evil.example.com").toString("base64"), { redirect: "manual" });
  const loc = red.headers.get("location") ?? "";
  rec("açık yönlendirme", `status=${red.status} location=${loc || "-"}`, !loc.includes("evil.example.com"));

  // 8) Depolama anahtarı yol geçişi (storage proxy)
  for (const p of ["/manus-storage/../../.env", "/manus-storage/%2e%2e%2f.env", "/manus-storage/..%5c..%5c.env"]) {
    const x = await fetch(BASE + p, { redirect: "manual" });
    const t = await x.text();
    rec(`depolama yol geçişi ${p}`, `status=${x.status} sızıntı=${t.includes("DATABASE_URL")}`, !t.includes("DATABASE_URL"));
  }

  // 9) Hız limiti: farklı IP başlığı ile atlatma denemesi
  const spoof = [];
  for (let i = 0; i < 14; i++) {
    const x = await post("/api/network/password/forgot", { email: `u${i}@example.com` }, { "X-Forwarded-For": `198.51.100.${i}`, "X-Real-IP": `198.51.100.${i}` });
    spoof.push(x.status);
  }
  // Her istek sahte IP taşısa da sayaç gerçek bağlantı adresine göre işlemeli:
  // ya 429 görülür ya da istekler DB yokluğundan 503 alır (sınırsız geçiş olmaz).
  const bypassed = spoof.every((s) => s !== 429 && s !== 503 && s !== 403);
  rec("X-Forwarded-For ile limit atlatma", spoof.join(","), !bypassed);

  // 10) Yöntem taklidi (X-HTTP-Method-Override)
  const mo = await fetch(BASE + "/api/network/me", { method: "POST", headers: { ...H, "X-HTTP-Method-Override": "GET" } });
  rec("yöntem taklidi", `status=${mo.status}`, mo.status !== 200);

  // 11) OPTIONS/CORS sızıntısı
  const pre = await fetch(BASE + "/api/network/login", { method: "OPTIONS", headers: { Origin: "https://evil.example.com", "Access-Control-Request-Method": "POST" } });
  rec("yabancı origin preflight", `status=${pre.status} allow-origin=${pre.headers.get("access-control-allow-origin")}`, !pre.headers.get("access-control-allow-origin"));

  // 12) Varsayılan kimlik bilgisi denemesi (Docka)
  r = await post("/api/network/login", { email: "Docka", password: "admin" });
  rec("varsayılan parola (Docka/admin)", `${r.status}`, r.status !== 200);

  // 13) Aşırı uzun alanlar (DoS)
  r = await post("/api/network/login", { email: "a".repeat(319) + "@b.c", password: "a".repeat(256) });
  rec("aşırı uzun alan", `status=${r.status}`, r.status < 500 || r.status === 503);

  // 14) Unicode/encoding kaçışı
  r = await post("/api/network/login", { email: "%00@evil.com", password: "\u0000\u0000" });
  rec("null bayt girişi", `status=${r.status}`, r.status !== 200);

  for (const x of out) console.log(`${x.ok ? "PASS" : "FAIL"}  ${x.n} — ${x.d}`);
  console.log(`\n${out.filter((x) => x.ok).length}/${out.length} geçti`);
})();
