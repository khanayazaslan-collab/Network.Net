import type { useRouter } from "expo-router";

/** Geri git; geçmiş yoksa (sayfa yenilendi / doğrudan açıldı) akışa dön. */
export function safeBack(router: ReturnType<typeof useRouter>): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
