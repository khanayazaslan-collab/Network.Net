import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance, Platform, useColorScheme } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { DEFAULT_SITE_DESIGN, type SitePalette } from "@shared/site-design";
import { useNetworkAuth } from "./network-auth";
import { getNetworkFontFamily, useNetworkDesign } from "./network-design";

export const NETWORK_COLORS: Record<"light" | "dark", SitePalette> = {
  light: DEFAULT_SITE_DESIGN.light,
  dark: DEFAULT_SITE_DESIGN.dark,
};

export type NetworkColorScheme = keyof typeof NETWORK_COLORS;
export type NetworkColors = SitePalette;

type ThemeContextValue = {
  scheme: NetworkColorScheme;
  colors: NetworkColors;
  fontFamily: string;
  radius: number;
  setScheme: (scheme: NetworkColorScheme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_KEY = "network.theme";

export function NetworkThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme() === "dark" ? "dark" : "light";
  const { design } = useNetworkDesign();
  const { user } = useNetworkAuth();
  const [scheme, setSchemeState] = useState<NetworkColorScheme>(systemScheme);

  useEffect(() => {
    let mounted = true;
    if (user) {
      setSchemeState(user.theme);
      return;
    }
    AsyncStorage.getItem(THEME_KEY)
      .then((value) => {
        if (mounted && (value === "light" || value === "dark"))
          setSchemeState(value);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [user?.id, user?.theme]);

  const setScheme = useCallback((next: NetworkColorScheme) => {
    setSchemeState(next);
    Appearance.setColorScheme?.(next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
  }, []);

  const colors = design[scheme] ?? NETWORK_COLORS[scheme];
  useEffect(() => {
    Appearance.setColorScheme?.(scheme);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.dataset.networkTheme = scheme;
      const meta = document.querySelector('meta[name="theme-color"]');
      meta?.setAttribute("content", colors.background);
      document.documentElement.dataset.networkFont = design.font;
      document.documentElement.style.setProperty(
        "--network-radius",
        `${design.radius}px`,
      );
    }
  }, [design.font, design.radius, scheme, colors.background]);

  const value = useMemo(
    () => ({
      scheme,
      colors,
      fontFamily: getNetworkFontFamily(design.font),
      radius: design.radius,
      setScheme,
    }),
    [colors, design.font, design.radius, scheme, setScheme],
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useNetworkTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context)
    throw new Error("useNetworkTheme must be used inside NetworkThemeProvider");
  return context;
}
