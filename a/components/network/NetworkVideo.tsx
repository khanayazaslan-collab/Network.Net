import { createElement, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  fetchNetworkMedia,
  networkMediaHeaders,
  networkMediaUrl,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";

function NativeVideo({
  uri,
  headers,
  style,
}: {
  uri: string;
  headers: Record<string, string>;
  style?: object;
}) {
  const player = useVideoPlayer({ uri, headers }, (instance) => {
    instance.loop = false;
  });
  return <VideoView player={player} style={style} nativeControls />;
}

/** Yetkili medya uç noktasından videoyu alıp oynatır (web: <video>, native: expo-video). */
export function NetworkVideo({
  mediaId,
  style,
}: {
  mediaId: number;
  style?: object;
}) {
  const { colors } = useNetworkTheme();
  const [webUrl, setWebUrl] = useState<string | null>(null);
  const [native, setNative] = useState<{
    uri: string;
    headers: Record<string, string>;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    (async () => {
      try {
        if (Platform.OS === "web") {
          const blob = await fetchNetworkMedia(mediaId);
          objectUrl = URL.createObjectURL(blob);
          if (active) setWebUrl(objectUrl);
        } else {
          const uri = await networkMediaUrl(mediaId);
          const headers = await networkMediaHeaders();
          if (active) setNative({ uri, headers });
        }
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  if (failed)
    return (
      <View
        style={[
          { alignItems: "center", justifyContent: "center", padding: 16 },
          style,
        ]}
      >
        <Text style={{ color: colors.muted }}>Video yüklenemedi.</Text>
      </View>
    );
  if (Platform.OS === "web") {
    if (!webUrl)
      return (
        <View
          style={[{ alignItems: "center", justifyContent: "center" }, style]}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      );
    return (
      <View style={style}>
        {createElement("video", {
          src: webUrl,
          controls: true,
          playsInline: true,
          preload: "metadata",
          style: {
            width: "100%",
            height: "100%",
            borderRadius: 8,
            background: "#000",
            objectFit: "contain",
          },
        })}
      </View>
    );
  }
  if (!native)
    return (
      <View style={[{ alignItems: "center", justifyContent: "center" }, style]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  return <NativeVideo uri={native.uri} headers={native.headers} style={style} />;
}
