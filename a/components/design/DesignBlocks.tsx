import { MaterialIcons } from "@expo/vector-icons";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type {
  DesignIcon,
  DesignPage,
  DesignSlot,
  SiteBlock,
} from "@shared/site-design";
import { useNetworkAuth } from "@/lib/network-auth";
import { safeDesignUrl } from "@/lib/network-design-helpers";
import { useNetworkDesign } from "@/lib/network-design";
import { useNetworkTheme } from "@/lib/network-theme";
import { NetworkImage } from "@/components/network/NetworkUI";

export function DesignBlocks({
  page,
  slot,
}: {
  page: DesignPage;
  slot: DesignSlot;
}) {
  const { authState } = useNetworkAuth();
  const { design } = useNetworkDesign();
  if (Platform.OS !== "web" || authState !== "authenticated") return null;
  const blocks = design.blocks.filter(
    (block) => block.page === page && block.slot === slot && block.enabled,
  );
  if (!blocks.length) return null;
  return (
    <View
      accessibilityLabel={`${slot} tasarım blokları`}
      style={{
        width: "100%",
        maxWidth: slot === "sidebar" ? 280 : 960,
        alignSelf: slot === "sidebar" ? "flex-end" : "center",
        marginTop: slot === "top" ? 2 : 12,
        marginBottom: slot === "bottom" ? 18 : 4,
      }}
    >
      {blocks.map((block) => (
        <PublishedBlock key={block.id} block={block} />
      ))}
    </View>
  );
}

function PublishedBlock({ block }: { block: SiteBlock }) {
  const { colors, radius, fontFamily } = useNetworkTheme();
  const router = useRouter();
  const open = () => {
    const href = safeDesignUrl(block.url);
    if (!href) return;
    if (href.startsWith("/")) {
      router.push(href as never);
    } else {
      Linking.openURL(href).catch(() => undefined);
    }
  };
  const icon = block.icon as React.ComponentProps<typeof MaterialIcons>["name"];
  const cardStyle = {
    borderColor: colors.border,
    borderRadius: radius,
    backgroundColor: colors.surface,
  };
  if (block.type === "spacer") {
    return (
      <View accessibilityLabel={block.title} style={{ height: block.height }} />
    );
  }
  if (block.type === "divider") {
    return (
      <View
        accessibilityLabel={block.title}
        style={{
          height: 1,
          backgroundColor: colors.border,
          marginVertical: 10,
        }}
      />
    );
  }
  if (block.type === "image") {
    return (
      <View style={[{ borderWidth: 1, overflow: "hidden" }, cardStyle]}>
        {block.mediaId ? (
          <NetworkImage
            mediaId={block.mediaId}
            style={{ width: "100%", height: block.height }}
            accessibilityLabel={block.title}
          />
        ) : (
          <View
            style={{
              height: block.height,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.elevated,
            }}
          >
            <MaterialIcons name="image" size={24} color={colors.muted} />
            <Text style={{ color: colors.muted, fontFamily, marginTop: 6 }}>
              Görsel hazırlanıyor
            </Text>
          </View>
        )}
      </View>
    );
  }
  if (block.type === "ad") {
    return (
      <View
        style={[
          {
            minHeight: block.height,
            borderWidth: 1,
            padding: 16,
            justifyContent: "center",
          },
          cardStyle,
        ]}
      >
        <MaterialIcons name="campaign" size={22} color={colors.navy} />
        <Text
          style={{
            color: colors.text,
            fontFamily,
            fontWeight: "800",
            marginTop: 8,
          }}
        >
          {block.title}
        </Text>
        <Text
          style={{
            color: colors.muted,
            fontFamily,
            fontSize: 12,
            marginTop: 3,
          }}
        >
          Yalnızca yer tutucu · reklam servisi bağlı değil
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={block.title}
      onPress={open}
      style={({ pressed }) => [
        {
          minHeight: Math.max(48, block.height),
          borderWidth: 1,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: pressed ? 0.78 : 1,
        },
        cardStyle,
      ]}
    >
      <MaterialIcons name={icon} size={20} color={colors.navy} />
      <Text
        style={{ color: colors.text, fontFamily, fontWeight: "800", flex: 1 }}
      >
        {block.title}
      </Text>
      <MaterialIcons name="arrow-forward" size={18} color={colors.accent} />
    </Pressable>
  );
}
