import { useMemo } from "react";
import { useNetworkTheme } from "@/lib/network-theme";

/** Rooms, room controls, and the rest of NETWORK share the same published palette. */
export function useRoomPalette() {
  const { colors } = useNetworkTheme();
  return useMemo(
    () => ({
      bg: colors.background,
      rail: colors.elevated,
      panel: colors.surface,
      panel2: colors.accentSoft,
      line: colors.border,
      text: colors.text,
      muted: colors.muted,
      accent: colors.accent,
      accentSoft: colors.accentSoft,
      live: colors.success,
      danger: colors.error,
    }),
    [colors],
  );
}
