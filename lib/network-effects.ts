import { createAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { getPushSoundEnabled } from "./network-push";

export type NetworkEffectKind =
  | "like"
  | "comment"
  | "notification"
  | "call"
  | "room-enter"
  | "room-exit";

const SOURCES: Record<NetworkEffectKind, number> = {
  like: require("@/assets/sounds/like.wav"),
  comment: require("@/assets/sounds/comment.wav"),
  notification: require("@/assets/sounds/notification.wav"),
  call: require("@/assets/sounds/call.wav"),
  "room-enter": require("@/assets/sounds/room-enter.wav"),
  "room-exit": require("@/assets/sounds/room-exit.wav"),
};

const players = new Map<NetworkEffectKind, ReturnType<typeof createAudioPlayer>>();
const listeners = new Set<(kind: NetworkEffectKind) => void>();

export function subscribeNetworkEffects(
  listener: (kind: NetworkEffectKind) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function playNetworkEffect(
  kind: NetworkEffectKind,
  options: { visual?: boolean } = {},
): void {
  if (options.visual !== false)
    for (const listener of listeners) listener(kind);
  if (Platform.OS !== "web")
    void Haptics.impactAsync(
      kind === "call" || kind === "notification"
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light,
    ).catch(() => undefined);
  void getPushSoundEnabled()
    .then((enabled) => {
      if (!enabled) return;
      let player = players.get(kind);
      if (!player) {
        player = createAudioPlayer(SOURCES[kind]);
        player.volume = 0.42;
        players.set(kind, player);
      }
      player.loop = kind === "call";
      void player.seekTo(0).catch(() => undefined);
      player.play();
    })
    .catch(() => undefined);
}

export function stopNetworkEffect(kind: NetworkEffectKind): void {
  const player = players.get(kind);
  if (!player) return;
  player.loop = false;
  player.pause();
  void player.seekTo(0).catch(() => undefined);
}
