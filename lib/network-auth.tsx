import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import type { NetworkStatus, NetworkUser } from "@shared/network";
import {
  apiErrorMessage,
  getMe,
  getNetworkApiBaseUrl,
  getNetworkStatus,
  login,
  logout,
  setCachedCsrfToken,
} from "./network-api";
import {
  clearNetworkToken,
  getNetworkToken,
  setNetworkToken,
} from "./network-auth-storage";
import { createContext, useContext } from "react";
import { unregisterPushNotifications } from "./network-push";

type AuthState = "loading" | "authenticated" | "anonymous" | "unconfigured";
type NetworkAuthContextValue = {
  user: NetworkUser | null;
  status: NetworkStatus | null;
  authState: AuthState;
  error: string | null;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<NetworkUser>;
  signOut: () => Promise<void>;
  setUser: (user: NetworkUser | null) => void;
};

const NetworkAuthContext = createContext<NetworkAuthContextValue | null>(null);

export function NetworkAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<NetworkUser | null>(null);
  const [status, setStatus] = useState<NetworkStatus | null>(null);
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    const base = await getNetworkApiBaseUrl();
    if (Platform.OS !== "web" && !base) {
      setAuthState("unconfigured");
      setUser(null);
      setStatus(null);
      return;
    }
    try {
      const serverStatus = await getNetworkStatus();
      setStatus(serverStatus);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Sunucu durumu alınamadı."));
      setAuthState("anonymous");
      return;
    }
    const token = await getNetworkToken();
    if (!token && Platform.OS !== "web") {
      setAuthState("anonymous");
      setUser(null);
      return;
    }
    try {
      const result = await getMe();
      setUser(result.user);
      setAuthState("authenticated");
    } catch (cause) {
      setUser(null);
      setAuthState("anonymous");
      if ((cause as { status?: number }).status !== 401)
        setError(apiErrorMessage(cause, "Oturum doğrulanamadı."));
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => setAuthState("anonymous"));
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await login(email, password);
    // Web'de token yoktur: oturum HttpOnly çerezde yaşar. Mobilde belirteç
    // güvenli depoya yazılır.
    if (result.token) await setNetworkToken(result.token);
    setCachedCsrfToken(result.csrfToken ?? null);
    setUser(result.user);
    setAuthState("authenticated");
    setError(null);
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPushNotifications().catch(() => undefined);
    try {
      await logout();
    } finally {
      setCachedCsrfToken(null);
      await clearNetworkToken();
      setUser(null);
      setAuthState("anonymous");
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      authState,
      error,
      refresh,
      signIn,
      signOut,
      setUser,
    }),
    [user, status, authState, error, refresh, signIn, signOut],
  );
  return (
    <NetworkAuthContext.Provider value={value}>
      {children}
    </NetworkAuthContext.Provider>
  );
}

export function useNetworkAuth(): NetworkAuthContextValue {
  const context = useContext(NetworkAuthContext);
  if (!context)
    throw new Error("useNetworkAuth must be used inside NetworkAuthProvider");
  return context;
}
