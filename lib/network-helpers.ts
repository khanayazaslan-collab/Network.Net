export class NetworkApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = "NetworkApiError";
    this.status = status;
    this.code = code;
  }
}

function isLoopbackOrPreview(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/[\[\]]/g, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("172.16.") ||
    host.startsWith("172.17.") ||
    host.startsWith("172.18.") ||
    host.startsWith("172.19.") ||
    host.startsWith("172.2") ||
    host.startsWith("172.30.") ||
    host.startsWith("172.31.") ||
    host.startsWith("8081-") ||
    host.startsWith("3000-") ||
    host.includes("preview") ||
    host.endsWith(".local") ||
    host.endsWith(".manus.computer")
  );
}

export function normalizeApiBaseUrl(
  value: string,
  requireExternalHttps = true,
): string {
  const raw = value.trim();
  if (!raw) return "";
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new NetworkApiError(
      "Sunucu adresi https:// ile başlayan geçerli bir adres olmalı.",
      0,
      "INVALID_BASE_URL",
    );
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash)
    throw new NetworkApiError(
      "Sunucu adresinde kullanıcı bilgisi, sorgu veya bağlantı parçası olamaz.",
      0,
      "INVALID_BASE_URL",
    );
  if (
    requireExternalHttps &&
    (parsed.protocol !== "https:" || isLoopbackOrPreview(parsed.hostname))
  )
    throw new NetworkApiError(
      "Mobil bağlantı yalnızca genel ağdaki harici bir HTTPS sunucusunu kabul eder.",
      0,
      "INVALID_BASE_URL",
    );
  if (
    !requireExternalHttps &&
    parsed.protocol !== "http:" &&
    parsed.protocol !== "https:"
  )
    throw new NetworkApiError(
      "Sunucu adresi http:// veya https:// ile başlamalı.",
      0,
      "INVALID_BASE_URL",
    );
  const pathname = parsed.pathname
    .replace(/\/+$/, "")
    .replace(/\/api\/network$/, "");
  return `${parsed.origin}${pathname === "/" ? "" : pathname}`;
}

export function parseNetworkToken(
  value: string | null | undefined,
): string | null {
  const input = (value ?? "").trim();
  if (!input) return null;
  try {
    const url = new URL(input);
    for (const key of [
      "token",
      "inviteToken",
      "emailToken",
      "resetToken",
      "verify",
      "reset",
    ]) {
      const token = url.searchParams.get(key);
      if (token) return token.trim();
    }
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
    for (const key of [
      "token",
      "inviteToken",
      "emailToken",
      "resetToken",
      "verify",
      "reset",
    ]) {
      const token = fragment.get(key);
      if (token) return token.trim();
    }
  } catch {
    // Raw token path below handles pasted codes.
  }
  return /^[^\s/?#]{8,512}$/.test(input) ? input : null;
}

const PALETTE_TR: Record<string, string> = {
  light: "açık tema",
  dark: "koyu tema",
};
const COLOR_TR: Record<string, string> = {
  text: "metin",
  muted: "soluk metin",
  surface_text: "kart üstündeki metin",
  surface_muted: "kart üstündeki soluk metin",
  elevated_text: "yükseltilmiş yüzeydeki metin",
  elevated_muted: "yükseltilmiş yüzeydeki soluk metin",
  button: "vurgu rengi (arka plana göre)",
  surface_button: "vurgu rengi (karta göre)",
};

/** Sunucunun `invalid_design:<neden>` kodunu anlaşılır Türkçeye çevirir. */
export function designReasonMessage(reason: string): string {
  const contrast = reason.match(/^(light|dark)_(.+)_contrast$/);
  if (contrast)
    return `Renkler okunaksız: ${PALETTE_TR[contrast[1]]} için ${COLOR_TR[contrast[2]] ?? contrast[2]} ile zemin rengi birbirine çok yakın. Daha farklı (daha açık/koyu) bir renk seç.`;
  const color = reason.match(/^(light|dark)_(.+)_color$/);
  if (color)
    return `${PALETTE_TR[color[1]]} için "${color[2]}" rengi geçerli bir renk kodu değil (#RRGGBB olmalı).`;
  const known: Record<string, string> = {
    unsafe_url:
      "Bağlantı geçersiz. Siteye ait bir sayfa (/ , /discover, /compose, /rooms, /messages, /profile) ya da izinli bir https adresi yaz; boşluk ve özel karakter olmasın.",
    unapproved_external_host:
      "Bu dış site adresine bağlantı verilemez; yalnızca izin verilen adresler kullanılabilir. Siteye ait sayfa yolu (ör. /rooms) kullan.",
    button_url_required: "Buton bloğu için bağlantı yazman gerekiyor.",
    block_height: "Blok yüksekliği 16 ile 600 arasında olmalı.",
    block_title: "Blok başlığı en fazla 240 karakter olabilir.",
    blocks_limit: "En fazla 40 blok eklenebilir.",
    duplicate_block_id: "İki bloğun kimliği aynı; birini silip yeniden ekle.",
    design_radius: "Köşe yuvarlaklığı 0 ile 24 arasında olmalı.",
    block_media: "Bloğun görseli geçersiz; görseli yeniden seç.",
    missing_design: "Tasarım verisi gönderilemedi, sayfayı yenile.",
  };
  return known[reason] ?? `Tasarım kuralı ihlal edildi (${reason}).`;
}

const API_ERROR_TR: Record<string, string> = {
  internal_error:
    "Sunucuda beklenmeyen bir sorun oluştu. Lütfen biraz sonra tekrar dene.",
  invalid_event_time:
    "Etkinlik tarihi gelecekte ve en fazla 366 gün içinde olmalı.",
  invalid_event_image:
    "Etkinlik görseli yüklenemedi. Başka bir görsel deneyin.",
  database_not_ready:
    "Veritabanı bağlantısı hazır değil. Sunucu ayarları kontrol ediliyor.",
  captcha_unavailable:
    "Güvenli kayıt şu anda yapılandırılmamış. CAPTCHA anahtarları eklenince tekrar dene.",
  request_too_large: "İstek izin verilen boyuttan büyük.",
  invalid_request_body: "İstek verisi okunamadı; lütfen tekrar dene.",
  wrong_password: "Kulüp parolası doğru değil.",
  too_many_attempts:
    "Çok fazla yanlış parola denendi. 10 dakika sonra tekrar dene.",
  premium_club_required:
    "Kulüp kurmak için NETWORKER veya üzeri premium plan gerekir.",
  invalid_credentials:
    "E-posta/kullanıcı adı veya parola eşleşmedi. Bilgileri kontrol edip tekrar dene.",
  premium_room_required:
    "Görüntülü oda kurmak için NETTER veya üzeri premium plan gerekir.",
  premium_required:
    "Hareketli profil görseli yalnızca yönetici, moderatör veya premium hesaplarda kullanılabilir.",
  media_too_large:
    "Dosya sınırı aşıldı. Profil fotoğrafı 50 MB, profil GIF'i 100 MB, kapak 100 MB, diğer görseller 5 MB olabilir.",
  animated_limits:
    "Hareketli görsel çok büyük: en çok 2000×2000 piksel, 400 kare ve toplam 150 milyon piksel olabilir. Boyutunu küçült.",
  media_type_mismatch:
    "Dosya türü desteklenmiyor ya da uzantısı içeriğiyle uyuşmuyor.",
  media_decode_failed: "Görsel dosyası okunamadı, bozuk olabilir.",
  media_dimensions_too_large: "Görselin boyutları çok büyük.",
  media_reencode_failed: "Görsel işlenemedi. Başka bir dosya dene.",
};

export function apiErrorMessage(
  error: unknown,
  fallback = "İşlem tamamlanamadı.",
): string {
  if (error instanceof NetworkApiError) {
    if (error.message.startsWith("invalid_design:"))
      return designReasonMessage(error.message.slice("invalid_design:".length));
    return API_ERROR_TR[error.message] ?? (error.message || fallback);
  }
  if (error instanceof Error) return error.message || fallback;
  return fallback;
}
