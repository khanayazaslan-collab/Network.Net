/**
 * NETWORK — uçtan uca işlevsel test (gerçek MySQL + gerçek API).
 *
 * Gereksinimler:
 *   1) MySQL çalışıyor ve DATABASE_URL geçerli (docker compose up -d db)
 *   2) Şema uygulanmış: npm run db:push
 *   3) Sunucu açık: node dist-test/run.cjs  (ya da sh scripts/start-test-server.sh)
 *   4) NETWORK_OWNER_PASSWORD test sunucusuyla aynı
 *
 * Çalıştırma:
 *   E2E_OWNER_PASSWORD='...' node scripts/e2e-functional.cjs
 *   PROBE_BASE=http://127.0.0.1:3000 node scripts/e2e-functional.cjs
 *
 * Docker/konteyner ağı: API yalnızca konteyner ağından erişilebiliyorsa (port
 * yayınlanmamışsa) bu betiği aynı ağda çalıştırın:
 *   docker run --rm --network a_default -e PROBE_BASE=http://app:3000 \
 *     -e E2E_OWNER_PASSWORD='...' -v "$PWD/scripts:/scripts:ro" \
 *     node:22-alpine node /scripts/e2e-functional.cjs
 *
 * Kapsam: HttpOnly çerez + CSRF akışı, profil, gönderi, beğeni, medya yükleme/
 * indirme, kulüp, arama, bildirim, güvenlik durumu, çıkış ve oturum iptali.
 */
const BASE = process.env.PROBE_BASE || "http://127.0.0.1:3100";
// Origin, sunucunun izin verdiği kaynakla eşleşmeli: HTTPS ve DNS adı
// (Docker içinde http://app:3000 aynı-kaynak sayılmaz).
const ORIGIN = process.env.PROBE_ORIGIN || BASE;
// Host başlığı: konteyner içinde "app" yerine gerçek alan adı gönderilir.
const HOST_HEADER = process.env.PROBE_HOST || "";
// Tünel arkasında: X-Forwarded-Host + X-Forwarded-Proto (ngrok/cloudflared gibi).
const FORWARDED_PROTO = process.env.PROBE_PROTO || "";
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD || "TestOwnerParola123";
const results = [];
const rec = (n, d, ok) => results.push({ n, d, ok });

let cookieJar = "";
// Çerez değerlerini de sakla: Set-Cookie'daki değer kodlanmış olabilir,
// sunucuya gönderirken kodlanmamış hâli gerekir.
const cookieValues = new Map();
let csrf = null;
// İstemci tarafı sırlar: oturum belirteci/CSRF yalnızca gövdede ya da çerezde.
const secrets = new Set();

function trackSecrets(json) {
  for (const key of ["token", "csrfToken", "refreshToken", "sessionToken"]) {
    const value = json?.[key];
    if (typeof value === "string" && value.length >= 12) secrets.add(value);
  }
}

/** Gövde/başlıklarda oturum sırrı sızıyor mu? */
function leaks(text) {
  for (const value of secrets) if (text.includes(value)) return value;
  return null;
}

function absorb(headers) {
  const raw = headers.getSetCookie ? headers.getSetCookie() : [];
  for (const c of raw) {
    const [pair] = c.split(";");
    const [name, ...rest] = pair.split("=");
    if (!name) continue;
    const value = rest.join("=");
    if (!value) continue;
    let decoded = value;
    try {
      decoded = decodeURIComponent(value);
    } catch {
      decoded = value;
    }
    cookieValues.set(name, decoded);
    const parts = cookieJar ? cookieJar.split("; ") : [];
    const kept = parts.filter((p) => !p.startsWith(name + "="));
    kept.push(`${name}=${value}`);
    cookieJar = kept.join("; ");
  }
}

function curlRequest(url, method, headerLines, bodyText) {
  const { spawnSync } = require("node:child_process");
  const args = ["-s", "-i", "-X", method, "--max-time", "30"];
  for (const line of headerLines) args.push("-H", line);
  if (bodyText !== undefined) args.push("--data-binary", bodyText);
  args.push(url);
  const out = spawnSync("curl", args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  if (out.error) return null;
  const raw = out.stdout || "";
  const split = raw.indexOf("\r\n\r\n");
  const head = split === -1 ? raw : raw.slice(0, split);
  const text = split === -1 ? "" : raw.slice(split + 4);
  const lines = head.split("\r\n");
  const status = Number((lines[0] || "").split(" ")[1] || 0);
  const setCookie = lines.filter((l) => /^set-cookie:/i.test(l)).map((l) => l.slice(11).trim());
  const map = new Map();
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    map.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
  }
  const headersObj = {
    get: (name) => map.get(name.toLowerCase()) ?? null,
    getSetCookie: () => setCookie,
  };
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status, text, json, headers: headersObj };
}

async function call(path, { method = "GET", body, headers = {} } = {}) {
  if (HOST_HEADER) {
    const headerLines = [`Origin: ${ORIGIN}`, `Host: ${HOST_HEADER}`];
    if (FORWARDED_PROTO) headerLines.push(`X-Forwarded-Proto: ${FORWARDED_PROTO}`);
    if (body !== undefined) headerLines.push("Content-Type: application/json");
    if (csrf && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) headerLines.push(`x-network-csrf: ${csrf}`);
    const canonicalCurl = [...cookieValues.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (canonicalCurl) headerLines.push(`Cookie: ${canonicalCurl}`);
    for (const [k, v] of Object.entries(headers)) headerLines.push(`${k}: ${v}`);
    const res = curlRequest(BASE + path, method, headerLines, body === undefined ? undefined : JSON.stringify(body));
    if (!res) throw new Error("curl çalıştırılamadı (tünel modu için curl gerekir)");
    absorb(res.headers);
    trackSecrets(res.json);
    return res;
  }
  // Node fetch "Host" başlığını yok sayar (RFC gereği); bu yüzden tünel
  // arkasında istekler alt süreçte curl ile gönderilir.
  const h = { Origin: ORIGIN, ...headers };
  if (HOST_HEADER && !h["x-forwarded-host"]) h["x-forwarded-host"] = HOST_HEADER;
  if (HOST_HEADER) h["x-forwarded-host"] = HOST_HEADER;
  if (FORWARDED_PROTO) h["x-forwarded-proto"] = FORWARDED_PROTO;
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (csrf && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) h["x-network-csrf"] = csrf;
  if (cookieJar) h.Cookie = cookieJar;
  // Kanonik çerez başlığı (yalnızca değeri olanlar), tarayıcının gönderdiği gibi.
  const canonical = [...cookieValues.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  if (canonical) h.Cookie = canonical;
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  absorb(res.headers);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  trackSecrets(json);
  return { status: res.status, text, json, headers: res.headers };
}

(async () => {
  let r = await call("/api/network/status");
  rec("durum ucu", `initialized=${r.json?.initialized}`, r.status === 200);

  // Sahip girişi: web'de belirteç GÖVDEDE DÖNMEMELİ, HttpOnly çerez + CSRF gelmeli.
  r = await call("/api/network/login", {
    method: "POST",
    body: { email: "Docka", password: OWNER_PASSWORD },
  });
  csrf = r.json?.csrfToken ?? null;
  const setCookie = (r.headers.getSetCookie?.() ?? []).join("|");
  rec(
    "sahip girişi (çerez + CSRF)",
    `status=${r.status} tokenGovdede=${Boolean(r.json?.token)} csrf=${Boolean(csrf)}`,
    r.status === 200 && !r.json?.token && Boolean(csrf),
  );
  rec("oturum çerezi HttpOnly", /HttpOnly/i.test(setCookie), /HttpOnly/i.test(setCookie));

  r = await call("/api/network/me");
  rec("çerezle /me", `status=${r.status} user=${r.json?.user?.username}`, r.status === 200 && r.json?.user?.username === "Docka");
  const leakMe = leaks(r.text);
  rec("yanıtlarda oturum sırrı yok", leakMe ? "SIZINTI" : "temiz", !leakMe);

  const saved = csrf;
  csrf = null;
  r = await call("/api/network/me", { method: "PATCH", body: { bio: "csrf testi" } });
  rec("CSRF'siz yazma 403", `status=${r.status} ${r.json?.error ?? ""}`, r.status === 403);
  csrf = saved;

  r = await call("/api/network/me", { method: "PATCH", body: { bio: "e2e profil" } });
  rec("CSRF ile profil güncelleme", `status=${r.status} bio=${r.json?.user?.bio}`, r.status === 200 && r.json?.user?.bio === "e2e profil");

  r = await call("/api/network/posts", { method: "POST", body: { body: "e2e gönderi", visibility: "public" } });
  const postId = r.json?.post?.id;
  rec("gönderi oluştur", `status=${r.status} id=${postId}`, r.status === 201 || r.status === 200);

  r = await call("/api/network/feed");
  rec("akış", `status=${r.status} adet=${r.json?.posts?.length}`, r.status === 200);
  if (postId) {
    r = await call(`/api/network/posts/${postId}/like`, { method: "POST" });
    rec("beğeni", `status=${r.status} liked=${r.json?.liked}`, r.status === 200);
  }

  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  r = await call("/api/network/media", { method: "POST", body: { data: png, mimeType: "image/png", purpose: "avatar" } });
  const mediaId = r.json?.mediaId;
  rec("medya yükleme", `status=${r.status} id=${mediaId}`, r.status === 201 || r.status === 200);
  if (mediaId) {
    const img = await call(`/api/network/media/${mediaId}`);
    rec(
      "medya indirme + güvenli başlıklar",
      `status=${img.status} nosniff=${img.headers.get("x-content-type-options")} csp=${Boolean(img.headers.get("content-security-policy"))}`,
      img.status === 200 && img.headers.get("x-content-type-options") === "nosniff" && Boolean(img.headers.get("content-security-policy")),
    );
  }

  // Kilitli kulüp: parolasız üye erişimi olmamalı.
  r = await call("/api/network/clubs", {
    method: "POST",
    body: { name: "e2e kulüp", description: "test" },
  });
  const clubId = r.json?.clubId ?? r.json?.club?.id ?? r.json?.id;
  // Kulüp oluşturma ücretli üyelik gerektirir: 403 premium_club_required
  // beklenen ve doğru davranıştır; diğer hatalar başarısızdır.
  const clubOk = r.status === 201 || r.status === 200 || (r.status === 403 && r.json?.error === "premium_club_required");
  rec("kulüp oluştur (yetki kapısı)", `status=${r.status} ${r.json?.error ?? "id=" + clubId}`, clubOk);

  // Yol geçişi denemesi: depolama anahtarı güvenlik duvarında reddedilmeli.
  r = await call("/api/network/media/..%2F..%2F.env");
  rec("yol geçişi reddedildi", `status=${r.status}`, r.status === 400 || r.status === 404);

  // Hız limiti: çok sayıda hatalı giriş 429 üretmeli (hesap kilidi değil, kova sınırı).
  let limited = false;
  for (let i = 0; i < 25 && !limited; i += 1) {
    const attempt = await call("/api/network/login", {
      method: "POST",
      body: { email: "Docka", password: `yanlis-${i}` },
    });
    if (attempt.status === 429) limited = true;
  }
  rec("kimlik denemelerinde hız limiti", `429=${limited}`, limited);

  r = await call("/api/network/discover?q=Network");
  rec("arama", `status=${r.status}`, r.status === 200);
  r = await call("/api/network/notifications");
  rec("bildirimler", `status=${r.status}`, r.status === 200);

  r = await call("/api/network/admin/security-status");
  rec("güvenlik durumu (sahip)", `status=${r.status} limiter=${r.json?.limiterStore?.mode}`, r.status === 200);

  r = await call("/api/network/logout", { method: "POST" });
  const cleared = (r.headers.getSetCookie?.() ?? []).join("|");
  rec("çıkış + çerez temizliği", `status=${r.status} temizlendi=${/Expires=Thu, 01 Jan 1970/.test(cleared)}`, r.status === 200);
  cookieJar = "";
  csrf = null;
  r = await call("/api/network/me");
  rec("çıkıştan sonra /me 401", `status=${r.status}`, r.status === 401);

  for (const x of results) console.log(`${x.ok ? "PASS" : "FAIL"}  ${x.n} — ${x.d}`);
  const passed = results.filter((x) => x.ok).length;
  console.log(`\n${passed}/${results.length} geçti`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((error) => {
  console.error("E2E çalıştırılamadı:", error?.message ?? error);
  process.exit(2);
});
