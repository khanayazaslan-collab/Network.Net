import { Platform, AppState } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { NetworkUser } from "@shared/network";
import {
  DEFAULT_SITE_DESIGN,
  type DesignFont,
  type SiteDesign,
  type StaffPermission,
} from "@shared/site-design";
import { apiErrorMessage, getPublishedSiteDesign } from "./network-api";
import { normalizeSiteDesign } from "./network-design-helpers";

export type NetworkDesignUser = NetworkUser & {
  permissions?: StaffPermission[];
  badgeMediaId?: number | null;
};

export type NetworkDesignContextValue = {
  design: SiteDesign;
  publishedRevision: number;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const NetworkDesignContext = createContext<NetworkDesignContextValue | null>(
  null,
);

export function canEditDesign(
  user: NetworkDesignUser | null | undefined,
): boolean {
  return Boolean(
    user &&
    (user.role === "owner" || user.permissions?.includes("design.edit")),
  );
}

export function canPublishDesign(
  user: NetworkDesignUser | null | undefined,
): boolean {
  return Boolean(
    user &&
    (user.role === "owner" || user.permissions?.includes("design.publish")),
  );
}

export function getNetworkFontFamily(font: DesignFont): string {
  if (font === "serif") return Platform.OS === "android" ? "serif" : "Georgia";
  if (font === "rounded") {
    return Platform.OS === "web" ? "Trebuchet MS" : "sans-serif";
  }
  return Platform.OS === "web" ? "Segoe UI" : "sans-serif";
}

export function NetworkDesignProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [design, setDesign] = useState<SiteDesign>(DEFAULT_SITE_DESIGN);
  const [publishedRevision, setPublishedRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPublishedSiteDesign();
      setDesign(normalizeSiteDesign(result.design));
      setPublishedRevision(
        typeof result.revision === "number" ? result.revision : 0,
      );
      setError(null);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Yayınlı görünüm alınamadı."));
      // Retain last successful public design during transient network failures.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
    if (Platform.OS !== "web") {
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void refresh();
      });
      return () => subscription.remove();
    }
    if (typeof window === "undefined") return;
    const handleFocus = () => refresh().catch(() => undefined);
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refresh]);

  const value = useMemo(
    () => ({ design, publishedRevision, loading, error, refresh }),
    [design, publishedRevision, loading, error, refresh],
  );
  return (
    <NetworkDesignContext.Provider value={value}>
      {children}
    </NetworkDesignContext.Provider>
  );
}

export function useNetworkDesign(): NetworkDesignContextValue {
  const context = useContext(NetworkDesignContext);
  if (!context)
    throw new Error(
      "useNetworkDesign must be used inside NetworkDesignProvider",
    );
  return context;
}
