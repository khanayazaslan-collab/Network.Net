import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Oturum belirteci yalnızca MOBİLDE saklanır (SecureStore: yalnızca harf, rakam,
// nokta, tire ve alt çizgi kabul eder). Web'de belirteç hiçbir yerde tutulmaz:
// sunucu oturumu HttpOnly çerez + CSRF belirteci ile yürütür.
const NETWORK_TOKEN_KEY = "network.app.token";

export async function getNetworkToken(): Promise<string | null> {
  try {
    // Web: JavaScript oturum belirtecini hiç görmez (XSS ile çalınamaz).
    if (Platform.OS === "web") return null;
    return await SecureStore.getItemAsync(NETWORK_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setNetworkToken(token: string): Promise<void> {
  if (!token.trim()) throw new Error("Geçersiz oturum belirteci.");
  if (Platform.OS === "web") {
    // Web'de belirteç saklanmaz; eski sürümlerden kalan kopya temizlenir.
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(NETWORK_TOKEN_KEY);
      window.localStorage.removeItem(NETWORK_TOKEN_KEY);
    }
    return;
  }
  // Belirteç yalnızca bu cihaz açıkken okunabilir (bulut yedeğine kopyalanmaz).
  await SecureStore.setItemAsync(NETWORK_TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function clearNetworkToken(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(NETWORK_TOKEN_KEY);
        window.localStorage.removeItem(NETWORK_TOKEN_KEY);
      }
      return;
    }
    await SecureStore.deleteItemAsync(NETWORK_TOKEN_KEY);
  } catch {
    // Best effort cleanup after a 401/logout.
  }
}
