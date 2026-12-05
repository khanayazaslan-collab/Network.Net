import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import {
  subscribeNetworkEffects,
  type NetworkEffectKind,
} from "@/lib/network-effects";

const PRESENTATION: Record<NetworkEffectKind, { icon: keyof typeof MaterialIcons.glyphMap; color: string }> = {
  like: { icon: "favorite", color: "#ff4b75" },
  comment: { icon: "chat-bubble", color: "#35c8df" },
  notification: { icon: "notifications-active", color: "#9275ff" },
  call: { icon: "call", color: "#67db9b" },
  "room-enter": { icon: "login", color: "#67db9b" },
  "room-exit": { icon: "logout", color: "#9aa6c0" },
};

export function NetworkEffectsHost() {
  const [active, setActive] = useState<NetworkEffectKind | null>(null);
  const scale = useRef(new Animated.Value(0.6)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const sequence = useRef(0);

  useEffect(() => subscribeNetworkEffects((kind) => {
    sequence.current += 1;
    const current = sequence.current;
    setActive(kind);
    scale.setValue(0.62);
    opacity.setValue(0);
    rotation.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.16, duration: 190, easing: Easing.out(Easing.back(1.5)), useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, speed: 18, bounciness: 7, useNativeDriver: true }),
      ]),
      Animated.timing(rotation, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.delay(420),
        Animated.timing(opacity, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]),
    ]).start(() => {
      if (sequence.current === current) setActive(null);
    });
  }), [opacity, rotation, scale]);

  if (!active) return null;
  const visual = PRESENTATION[active];
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 9999, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ opacity, transform: [{ scale }], alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={{ position: "absolute", width: 116, height: 116, borderRadius: 58, borderWidth: 1, borderColor: visual.color, opacity: 0.42, transform: [{ rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ["-24deg", "36deg"] }) }] }} />
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: Platform.OS === "web" ? "rgba(25,30,46,.86)" : "rgba(25,30,46,.92)", borderWidth: 1, borderColor: visual.color, alignItems: "center", justifyContent: "center", shadowColor: visual.color, shadowOpacity: 0.45, shadowRadius: 24, elevation: 14 }}>
          <MaterialIcons name={visual.icon} size={38} color={visual.color} />
        </View>
      </Animated.View>
    </View>
  );
}
