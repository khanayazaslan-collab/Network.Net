import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const NETWORK_TOKEN_KEY = "network.app.token";

export async function getNetworkToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web")
      return typeof window === "undefined"
        ? null
        : window.sessionStorage.getItem(NETWORK_TOKEN_KEY);
    return await SecureStore.getItemAsync(NETWORK_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setNetworkToken(token: string): Promise<void> {
  if (!token.trim()) throw new Error("Geçersiz oturum belirteci.");
  if (Platform.OS === "web") {
    if (typeof window !== "undefined")
      window.sessionStorage.setItem(NETWORK_TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(NETWORK_TOKEN_KEY, token);
}

export async function clearNetworkToken(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined")
        window.sessionStorage.removeItem(NETWORK_TOKEN_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(NETWORK_TOKEN_KEY);
  } catch {
    // Best effort cleanup after a 401/logout.
  }
}
