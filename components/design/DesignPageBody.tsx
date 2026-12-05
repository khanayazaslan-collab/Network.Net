import type { ReactNode } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import type { DesignPage } from "@shared/site-design";
import { useNetworkDesign } from "@/lib/network-design";
import { DesignBlocks } from "./DesignBlocks";
export function DesignPageBody({
  page,
  children,
}: {
  page: DesignPage;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const { design } = useNetworkDesign();
  const hasSidebar =
    Platform.OS === "web" &&
    design.blocks.some(
      (b) => b.page === page && b.slot === "sidebar" && b.enabled,
    );
  const wide = width >= 1100;
  return (
    <View
      style={{
        width: "100%",
        maxWidth: Platform.OS === "web" ? 1520 : 1180,
        alignSelf: "center",
        flexDirection: hasSidebar && wide ? "row" : "column",
        gap: hasSidebar ? 24 : 0,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      {hasSidebar ? (
        <View style={{ width: wide ? 280 : "100%" }}>
          <DesignBlocks page={page} slot="sidebar" />
        </View>
      ) : null}
    </View>
  );
}
