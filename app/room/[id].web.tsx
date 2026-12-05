import { useLocalSearchParams, useRouter } from "expo-router";
import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { NetworkAvatar } from "@/components/network/NetworkUI";
import { RoomsSidebar } from "@/components/network/RoomsSidebar";
import { useRoomPalette } from "@/components/network/rooms-theme";
import { apiErrorMessage } from "@/lib/network-api";
import { playNetworkEffect } from "@/lib/network-effects";
import { useNetworkAuth } from "@/lib/network-auth";
import {
  closeRoom,
  kickRoomParticipant,
  joinRoom,
  getRoomIceServers,
  leaveRoom,
  listRooms,
  sendRoomMessage,
  setRoomParticipantMedia,
  type RoomMessage,
  syncRoom,
  type IncomingSignal,
  type OutgoingSignal,
  type RoomMember,
  type RoomSummary,
} from "@/lib/network-rooms";

const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
const SYNC_INTERVAL_MS = 1200;

type Peer = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[] };

function mediaErrorMessage(cause: unknown): string {
  const name = cause instanceof DOMException ? cause.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Tarayıcı kamera/mikrofon iznini reddetti. Adres çubuğundaki kilit simgesinden izni açıp tekrar dene ya da yalnızca dinleyerek katıl.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Kamera veya mikrofon bulunamadı. Cihazını kontrol et ya da yalnızca dinleyerek katıl.";
  if (name === "NotReadableError")
    return "Kamera/mikrofon başka bir uygulama tarafından kullanılıyor olabilir.";
  return "Kamera/mikrofon açılamadı.";
}

function DockButton({
  icon,
  label,
  onPress,
  tone = "neutral",
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: "neutral" | "off" | "danger";
}) {
  const ROOM = useRoomPalette();
  const background =
    tone === "danger" ? ROOM.danger : tone === "off" ? ROOM.panel2 : ROOM.accent;
  const color = tone === "off" ? ROOM.text : "#FFFFFF";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: background,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: tone === "neutral" ? 1 : 0,
        borderColor: ROOM.line,
      }}
    >
      <MaterialIcons name={icon} size={26} color={color} />
    </Pressable>
  );
}

function StreamTile({
  stream,
  name,
  avatarId,
  muted,
  showVideo,
  width,
  height,
  you,
}: {
  stream: MediaStream | null;
  name: string;
  avatarId: number | null;
  muted: boolean;
  showVideo: boolean;
  width: number;
  height: number;
  you?: boolean;
}) {
  const ROOM = useRoomPalette();
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  useEffect(() => {
    const element = mediaRef.current;
    if (element && element.srcObject !== stream) element.srcObject = stream;
  }, [stream]);
  const hasVideo = showVideo && !!stream && stream.getVideoTracks().length > 0;
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: ROOM.panel2,
        borderWidth: 2,
        borderColor: you ? ROOM.accent : ROOM.line,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {hasVideo
        ? createElement("video", {
            ref: mediaRef,
            autoPlay: true,
            playsInline: true,
            muted,
            style: {
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: you ? "scaleX(-1)" : undefined,
            },
          })
        : createElement("audio", {
            ref: mediaRef,
            autoPlay: true,
            muted,
            style: { display: "none" },
          })}
      {hasVideo ? null : (
        <NetworkAvatar
          name={name}
          mediaId={avatarId}
          size={Math.max(56, Math.min(110, Math.round(height * 0.42)))}
        />
      )}
      <View
        style={{
          position: "absolute",
          left: 10,
          bottom: 10,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: 8,
          backgroundColor: "rgba(8,9,20,0.62)",
        }}
      >
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>
          {name}
          {you ? " (sen)" : ""}
        </Text>
      </View>
    </View>
  );
}

export default function RoomScreen() {
  const ROOM = useRoomPalette();
  const params = useLocalSearchParams<{ id: string }>();
  const roomId = String(params.id);
  const router = useRouter();
  const { user } = useNetworkAuth();
  const { width } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const myId = user?.id ?? 0;

  const [phase, setPhase] = useState<"ask" | "joining" | "live" | "closed">(
    "ask",
  );
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [remote, setRemote] = useState<Record<number, MediaStream>>({});
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [forcedAudioOff, setForcedAudioOff] = useState(false);
  const [forcedVideoOff, setForcedVideoOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const lastMessageId = useRef(0);

  const localRef = useRef<MediaStream | null>(null);
  const peers = useRef<Map<number, Peer>>(new Map());
  const iceServers = useRef<RTCIceServer[]>(ICE_SERVERS);
  const outbox = useRef<OutgoingSignal[]>([]);
  const lastSignalId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(true);
  const roomKind = useRef<"voice" | "video" | "text">("voice");

  const closePeer = useCallback((id: number) => {
    const peer = peers.current.get(id);
    if (peer) {
      peer.pc.onicecandidate = null;
      peer.pc.ontrack = null;
      peer.pc.onconnectionstatechange = null;
      peer.pc.close();
      peers.current.delete(id);
    }
    setRemote((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const createPeer = useCallback(
    (remoteId: number, initiator: boolean): Peer => {
      const pc = new RTCPeerConnection({ iceServers: iceServers.current });
      const peer: Peer = { pc, pending: [] };
      const stream = localRef.current;
      if (stream && stream.getTracks().length > 0) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      } else if (initiator) {
        pc.addTransceiver("audio", { direction: "recvonly" });
        if (roomKind.current === "video")
          pc.addTransceiver("video", { direction: "recvonly" });
      }
      pc.onicecandidate = (event) => {
        if (event.candidate)
          outbox.current.push({
            to: remoteId,
            type: "candidate",
            payload: JSON.stringify(event.candidate.toJSON()),
          });
      };
      pc.ontrack = (event) => {
        const incoming = event.streams[0];
        if (incoming) setRemote((current) => ({ ...current, [remoteId]: incoming }));
      };
      pc.onconnectionstatechange = () => {
        // Drop failed peers so the next room sync can negotiate a fresh offer.
        // A disconnected ICE state is allowed to recover without tearing down.
        if (pc.connectionState === "failed") closePeer(remoteId);
      };
      peers.current.set(remoteId, peer);
      return peer;
    },
    [closePeer],
  );

  const startOffer = useCallback(
    async (remoteId: number) => {
      const { pc } = createPeer(remoteId, true);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      outbox.current.push({
        to: remoteId,
        type: "offer",
        payload: JSON.stringify(pc.localDescription),
      });
    },
    [createPeer],
  );

  const handleSignal = useCallback(
    async (signal: IncomingSignal) => {
      const data = JSON.parse(signal.payload);
      if (signal.type === "offer") {
        closePeer(signal.from);
        const peer = createPeer(signal.from, false);
        await peer.pc.setRemoteDescription(data);
        for (const candidate of peer.pending.splice(0))
          await peer.pc.addIceCandidate(candidate).catch(() => undefined);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        outbox.current.push({
          to: signal.from,
          type: "answer",
          payload: JSON.stringify(peer.pc.localDescription),
        });
        return;
      }
      const peer = peers.current.get(signal.from);
      if (!peer) return;
      if (signal.type === "answer") {
        if (peer.pc.signalingState === "have-local-offer") {
          await peer.pc.setRemoteDescription(data);
          for (const candidate of peer.pending.splice(0))
            await peer.pc.addIceCandidate(candidate).catch(() => undefined);
        }
      } else if (peer.pc.remoteDescription) {
        await peer.pc.addIceCandidate(data).catch(() => undefined);
      } else {
        peer.pending.push(data);
      }
    },
    [closePeer, createPeer],
  );

  const cleanup = useCallback(() => {
    stopped.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    for (const id of [...peers.current.keys()]) closePeer(id);
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    setLocal(null);
  }, [closePeer]);

  useEffect(() => {
    let active = true;
    listRooms()
      .then((result) => {
        if (!active) return;
        const found = result.rooms.find((item) => item.id === roomId);
        if (found) {
          setRoom(found);
          roomKind.current = found.kind;
        } else setPhase("closed");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [roomId]);

  const loop = useCallback(async () => {
    if (stopped.current) return;
    try {
      const sending = outbox.current.splice(0, 60);
      const result = await syncRoom(
        roomId,
        lastSignalId.current,
        sending,
        lastMessageId.current,
      );
      if (stopped.current) return;
      setMembers(result.participants);
      const self = result.participants.find((participant) => participant.id === myId);
      if (self) {
        setForcedAudioOff(Boolean(self.forcedAudioOff));
        setForcedVideoOff(Boolean(self.forcedVideoOff));
        if (self.forcedAudioOff) {
          localRef.current?.getAudioTracks().forEach((track) => (track.enabled = false));
          setMicOn(false);
        }
        if (self.forcedVideoOff) {
          localRef.current?.getVideoTracks().forEach((track) => (track.enabled = false));
          setCamOn(false);
        }
      }
      if (result.messages.length > 0) {
        lastMessageId.current = result.messages[result.messages.length - 1].id;
        setMessages((current) => [...current, ...result.messages].slice(-200));
      }
      const present = new Set(result.participants.map((p) => p.id));
      for (const id of [...peers.current.keys()])
        if (!present.has(id)) closePeer(id);
      for (const signal of result.signals) {
        lastSignalId.current = Math.max(lastSignalId.current, signal.id);
        await handleSignal(signal).catch(() => undefined);
      }
      // Küçük kimlik başlatır: iki taraf aynı anda teklif göndermesin.
      for (const member of result.participants) {
        if (member.id === myId || peers.current.has(member.id)) continue;
        if (roomKind.current === "text") continue;
        if (myId < member.id) await startOffer(member.id).catch(() => undefined);
      }
    } catch (cause) {
      const message = apiErrorMessage(cause, "");
      if (message === "room_not_found" || message === "not_in_room") {
        cleanup();
        setPhase("closed");
        return;
      }
    }
    if (!stopped.current)
      timer.current = setTimeout(() => void loop(), SYNC_INTERVAL_MS);
  }, [roomId, myId, closePeer, handleSignal, startOffer, cleanup]);

  const enter = async (withMedia: boolean) => {
    setError(null);
    setPhase("joining");
    try {
      if (withMedia) {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error(
            "Kamera/mikrofon yalnızca HTTPS veya localhost üzerinden çalışır.",
          );
      }
      const joined = await joinRoom(roomId, password || undefined);
      const ice = await getRoomIceServers().catch(() => null);
      iceServers.current = ice?.iceServers ?? ICE_SERVERS;
      roomKind.current = joined.room.kind;
      setRoom(joined.room);
      setMembers(joined.room.participants);
      if (withMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: joined.room.kind === "video",
          });
          localRef.current = stream;
          setLocal(stream);
          setMicOn(true);
          setCamOn(stream.getVideoTracks().length > 0);
        } catch (cause) {
          await leaveRoom(roomId).catch(() => undefined);
          throw new Error(mediaErrorMessage(cause));
        }
      }
      stopped.current = false;
      lastSignalId.current = 0;
      lastMessageId.current = 0;
      setMessages([]);
      setPhase("live");
      playNetworkEffect("room-enter");
      void loop();
    } catch (cause) {
      setPhase("ask");
      const text =
        cause instanceof Error && !("status" in cause)
          ? cause.message
          : apiErrorMessage(cause, "Odaya katılınamadı.");
      setError(
        (
          {
            room_full: "Oda dolu (en fazla 6 kişi).",
            room_not_found: "Bu oda artık açık değil.",
            blocked: "Bu odada seninle engel ilişkisi olan bir üye var.",
            wrong_password: "Oda parolası yanlış.",
            too_many_attempts:
              "Çok fazla yanlış deneme. 10 dakika sonra tekrar dene.",
          } as Record<string, string>
        )[text] ?? text,
      );
    }
  };

  const leave = useCallback(async () => {
    cleanup();
    playNetworkEffect("room-exit");
    await leaveRoom(roomId).catch(() => undefined);
    router.replace("/(tabs)/rooms" as never);
  }, [cleanup, roomId, router]);

  const switchRoom = useCallback(
    (target: RoomSummary) => {
      if (target.id === roomId) return;
      const wasLive = !stopped.current;
      cleanup();
      if (wasLive) void leaveRoom(roomId).catch(() => undefined);
      setRoom(null);
      setPassword("");
      setMembers([]);
      setRemote({});
      setError(null);
      setPhase("ask");
      router.replace(`/room/${target.id}` as never);
    },
    [cleanup, roomId, router],
  );

  useEffect(
    () => () => {
      if (!stopped.current) {
        cleanup();
        void leaveRoom(roomId).catch(() => undefined);
      }
    },
    [cleanup, roomId],
  );

  const sendMessage = async () => {
    const text = chatText.trim();
    if (!text) return;
    setChatText("");
    try {
      await sendRoomMessage(roomId, text);
    } catch (cause) {
      setChatText(text);
      setError(apiErrorMessage(cause, "Mesaj gönderilemedi."));
    }
  };

  const toggleMic = () => {
    const next = !micOn && !forcedAudioOff;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicOn(next);
  };
  const toggleCam = () => {
    const next = !camOn && !forcedVideoOff;
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamOn(next);
  };

  const names = new Map(members.map((m) => [m.id, m.displayName]));
  const isVideo = room?.kind === "video";
  const hasLocalVideo = !!local && local.getVideoTracks().length > 0;
  const isRoomOwner = room?.createdBy === myId || user?.role === "admin" || user?.role === "owner";
  const manageParticipant = async (member: RoomMember, media: "audio" | "video") => {
    try {
      const input = media === "audio"
        ? { audioOff: !member.forcedAudioOff }
        : { videoOff: !member.forcedVideoOff };
      const result = await setRoomParticipantMedia(roomId, member.id, input);
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, ...result.participant }
        : item));
    } catch (cause) {
      setError(apiErrorMessage(cause, "Üye ayarı değiştirilemedi."));
    }
  };
  const removeParticipant = async (member: RoomMember) => {
    try {
      await kickRoomParticipant(roomId, member.id);
      setMembers((current) => current.filter((item) => item.id !== member.id));
      closePeer(member.id);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Üye odadan çıkarılamadı."));
    }
  };
  const endRoom = async () => {
    try {
      await closeRoom(roomId);
      cleanup();
      setPhase("closed");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Oda kapatılamadı."));
    }
  };

  const others = members.filter((m) => m.id !== myId);
  const tileCount = 1 + others.length;
  const cols = tileCount <= 1 ? 1 : tileCount <= 4 ? 2 : 3;
  const gap = 14;
  const tileW =
    gridWidth > 0
      ? Math.min(760, Math.floor((gridWidth - gap * (cols - 1)) / cols))
      : 260;
  const tileH = Math.round((tileW * 9) / 16);
  const isText = room?.kind === "text";
  const kindLabel = isVideo ? "Görüntülü" : isText ? "Yazılı" : "Sesli";

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: ROOM.bg }}>
      {width >= 900 ? (
        <RoomsSidebar activeId={roomId} onSelect={switchRoom} />
      ) : null}
      <View style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            minHeight: 56,
            paddingHorizontal: 20,
            borderBottomWidth: 1,
            borderBottomColor: ROOM.line,
          }}
        >
          <MaterialIcons
            name={isVideo ? "videocam" : room?.kind === "text" ? "chat" : "volume-up"}
            size={22}
            color={ROOM.muted}
          />
          <Text
            numberOfLines={1}
            style={{ color: ROOM.text, fontWeight: "900", fontSize: 17, flexShrink: 1 }}
          >
            {room?.name ?? "Oda"}
          </Text>
          {phase === "live" ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
                backgroundColor: "rgba(25,211,174,0.14)",
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: ROOM.live,
                }}
              />
              <Text style={{ color: ROOM.live, fontWeight: "800", fontSize: 12 }}>
                {kindLabel} · {members.length} kişi
              </Text>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Odalara dön"
            onPress={() => void leave()}
            style={{
              minHeight: 38,
              paddingHorizontal: 14,
              borderRadius: 19,
              backgroundColor: ROOM.panel2,
              borderWidth: 1,
              borderColor: ROOM.line,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <MaterialIcons name="arrow-back" size={18} color={ROOM.text} />
            <Text style={{ color: ROOM.text, fontWeight: "800" }}>Odalar</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, flexGrow: 1 }}>
          {error ? (
            <View
              style={{
                padding: 12,
                borderRadius: 10,
                backgroundColor: "rgba(255,92,122,0.14)",
                marginBottom: 14,
              }}
            >
              <Text style={{ color: ROOM.danger, fontWeight: "700" }}>{error}</Text>
            </View>
          ) : null}

          {phase === "closed" ? (
            <View style={{ alignItems: "center", marginTop: 60, gap: 14 }}>
              <Text style={{ color: ROOM.text, fontSize: 20, fontWeight: "900" }}>
                Oda kapandı.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/(tabs)/rooms" as never)}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 22,
                  borderRadius: 22,
                  backgroundColor: ROOM.accent,
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#fff", fontWeight: "800" }}>Odalara dön</Text>
              </Pressable>
            </View>
          ) : null}

          {phase === "ask" || phase === "joining" ? (
            <View
              style={{
                alignSelf: "center",
                width: "100%",
                maxWidth: 520,
                marginTop: 40,
                padding: 28,
                borderRadius: 22,
                backgroundColor: ROOM.panel,
                borderWidth: 1,
                borderColor: ROOM.line,
                alignItems: "center",
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 20,
                  backgroundColor: ROOM.accent,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
              >
                <MaterialIcons name="graphic-eq" size={34} color="#fff" />
              </View>
              <Text style={{ color: ROOM.text, fontSize: 22, fontWeight: "900" }}>
                {room?.name ?? "Odaya katıl"}
              </Text>
              <Text
                style={{
                  color: ROOM.muted,
                  textAlign: "center",
                  lineHeight: 22,
                  marginTop: 8,
                  marginBottom: 20,
                }}
              >
                {isText
                  ? "Yazılı odaya katılınca mesajlaşabilirsin."
                  : "Katıldığında tarayıcı mikrofon (görüntülü odalarda kamera) iznini isteyecek. İzin vermezsen yalnızca dinleyerek katılabilirsin."}
              </Text>
              {room?.locked ? (
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Oda parolası"
                  placeholderTextColor={ROOM.muted}
                  secureTextEntry
                  maxLength={64}
                  style={{
                    alignSelf: "stretch",
                    minHeight: 46,
                    borderRadius: 10,
                    paddingHorizontal: 14,
                    marginBottom: 12,
                    backgroundColor: ROOM.bg,
                    color: ROOM.text,
                  }}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={phase === "joining"}
                onPress={() => void enter(!isText)}
                style={{
                  alignSelf: "stretch",
                  minHeight: 50,
                  borderRadius: 25,
                  backgroundColor: ROOM.live,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: phase === "joining" ? 0.6 : 1,
                }}
              >
                <Text style={{ color: "#06241D", fontWeight: "900", fontSize: 16 }}>
                  {phase === "joining"
                    ? "Bağlanıyor…"
                    : isText
                      ? "Odaya katıl"
                      : "Kamera/mikrofonla katıl"}
                </Text>
              </Pressable>
              {isText ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={phase === "joining"}
                onPress={() => void enter(false)}
                style={{
                  alignSelf: "stretch",
                  minHeight: 46,
                  borderRadius: 23,
                  marginTop: 10,
                  backgroundColor: ROOM.panel2,
                  borderWidth: 1,
                  borderColor: ROOM.line,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: ROOM.text, fontWeight: "800" }}>
                  Yalnızca dinleyerek katıl
                </Text>
              </Pressable>
              )}
            </View>
          ) : null}

          {phase === "live" && isText ? (
            <View style={{ gap: 8 }}>
              {messages.length === 0 ? (
                <Text style={{ color: ROOM.muted, textAlign: "center", marginTop: 30 }}>
                  Henüz mesaj yok. İlk mesajı sen yaz.
                </Text>
              ) : null}
              {messages.map((message) => {
                const mine = message.from === myId;
                return (
                  <View
                    key={message.id}
                    style={{
                      alignSelf: mine ? "flex-end" : "flex-start",
                      maxWidth: "80%",
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 16,
                      backgroundColor: mine ? ROOM.accent : ROOM.panel2,
                    }}
                  >
                    {mine ? null : (
                      <Text style={{ color: ROOM.live, fontWeight: "800", fontSize: 12, marginBottom: 2 }}>
                        {message.name}
                      </Text>
                    )}
                    <Text style={{ color: ROOM.text, fontSize: 15, lineHeight: 21 }}>
                      {message.text}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {phase === "live" && !isText ? (
            <View onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap,
                  justifyContent: "center",
                }}
              >
                <StreamTile
                  stream={local}
                  name={user?.displayName ?? "Ben"}
                  avatarId={user?.avatarId ?? null}
                  muted
                  showVideo={!!isVideo && camOn}
                  width={tileW}
                  height={tileH}
                  you
                />
                {others.map((member) => (
                  <StreamTile
                    key={member.id}
                    stream={remote[member.id] ?? null}
                    name={member.displayName}
                    avatarId={member.avatarId}
                    muted={false}
                    showVideo={!!isVideo}
                    width={tileW}
                    height={tileH}
                  />
                ))}
              </View>
              <Text
                style={{
                  color: ROOM.muted,
                  fontSize: 12,
                  textAlign: "center",
                  marginTop: 18,
                }}
              >
                Bağlantı kişiler arasında doğrudan kurulur. Bazı ağlarda
                (sıkı güvenlik duvarı/NAT) bağlantı kurulamayabilir.
              </Text>
            </View>
          ) : null}
          {phase === "live" && width < 1100 && isRoomOwner ? (
            <View style={{ marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: ROOM.panel, borderWidth: 1, borderColor: ROOM.line }}>
              <Text style={{ color: ROOM.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1, marginBottom: 8 }}>KATILIMCI YÖNETİMİ · {members.length}</Text>
              {members.filter((member) => member.id !== myId).map((member) => (
                <View key={member.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, borderTopWidth: 1, borderTopColor: ROOM.line }}>
                  <Text numberOfLines={1} style={{ color: ROOM.text, fontWeight: "700", flex: 1 }}>{member.displayName}</Text>
                  {room?.kind !== "text" ? <DockButton icon={member.forcedAudioOff ? "mic" : "mic-off"} label={member.forcedAudioOff ? "Sesi aç" : "Sesi kapat"} onPress={() => void manageParticipant(member, "audio")} /> : null}
                  {room?.kind === "video" ? <DockButton icon={member.forcedVideoOff ? "videocam" : "videocam-off"} label={member.forcedVideoOff ? "Kamerayı aç" : "Kamerayı kapat"} onPress={() => void manageParticipant(member, "video")} /> : null}
                  <DockButton icon="person-remove" label="Odadan çıkar" tone="danger" onPress={() => void removeParticipant(member)} />
                </View>
              ))}
              <Pressable accessibilityRole="button" onPress={() => void endRoom()} style={{ minHeight: 42, justifyContent: "center", marginTop: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: ROOM.danger }}>
                <Text style={{ color: "#fff", fontWeight: "800", textAlign: "center" }}>Odayı kapat</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        {phase === "live" && isText ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              padding: 12,
              borderTopWidth: 1,
              borderTopColor: ROOM.line,
              backgroundColor: ROOM.rail,
            }}
          >
            <TextInput
              value={chatText}
              onChangeText={setChatText}
              onSubmitEditing={() => void sendMessage()}
              placeholder="Mesaj yaz…"
              placeholderTextColor={ROOM.muted}
              maxLength={1000}
              style={{
                flex: 1,
                minHeight: 46,
                borderRadius: 23,
                paddingHorizontal: 18,
                backgroundColor: ROOM.panel2,
                color: ROOM.text,
              }}
            />
            <DockButton icon="send" label="Gönder" onPress={() => void sendMessage()} />
            <DockButton icon="call-end" label="Odadan ayrıl" tone="danger" onPress={() => void leave()} />
          </View>
        ) : null}

        {phase === "live" && !isText ? (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              gap: 14,
              paddingVertical: 14,
              borderTopWidth: 1,
              borderTopColor: ROOM.line,
              backgroundColor: ROOM.rail,
            }}
          >
            {local ? (
              <DockButton
                icon={micOn ? "mic" : "mic-off"}
                label={micOn ? "Mikrofonu kapat" : "Mikrofonu aç"}
                tone={micOn ? "neutral" : "off"}
                onPress={toggleMic}
              />
            ) : null}
            {hasLocalVideo ? (
              <DockButton
                icon={camOn ? "videocam" : "videocam-off"}
                label={camOn ? "Kamerayı kapat" : "Kamerayı aç"}
                tone={camOn ? "neutral" : "off"}
                onPress={toggleCam}
              />
            ) : null}
            <DockButton
              icon="call-end"
              label="Odadan ayrıl"
              tone="danger"
              onPress={() => void leave()}
            />
          </View>
        ) : null}
      </View>

      {width >= 1100 && phase === "live" ? (
        <View
          style={{
            width: 250,
            backgroundColor: ROOM.panel,
            borderLeftWidth: 1,
            borderLeftColor: ROOM.line,
            padding: 16,
          }}
        >
          <Text
            style={{
              color: ROOM.muted,
              fontSize: 11.5,
              fontWeight: "800",
              letterSpacing: 1.2,
              marginBottom: 10,
            }}
          >
            ODADA — {members.length}
          </Text>
          {members.map((member) => (
            <View
              key={member.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                minHeight: 44,
              }}
            >
              <NetworkAvatar
                name={member.displayName}
                mediaId={member.avatarId}
                size={32}
              />
              <Text
                numberOfLines={1}
                style={{ color: ROOM.text, fontWeight: "700", flex: 1 }}
              >
                {member.displayName}
                {member.id === myId ? " (sen)" : ""}
              </Text>
              {isRoomOwner && member.id !== myId && member.role === "member" ? (
                <View style={{ flexDirection: "row", gap: 4 }}>
                  {room?.kind !== "text" ? (
                    <>
                      <DockButton
                        icon={member.forcedAudioOff ? "mic" : "mic-off"}
                        label={member.forcedAudioOff ? "Üyenin sesini aç" : "Üyenin sesini kapat"}
                        onPress={() => void manageParticipant(member, "audio")}
                      />
                      {room?.kind === "video" ? (
                        <DockButton
                          icon={member.forcedVideoOff ? "videocam" : "videocam-off"}
                          label={member.forcedVideoOff ? "Üyenin kamerasını aç" : "Üyenin kamerasını kapat"}
                          onPress={() => void manageParticipant(member, "video")}
                        />
                      ) : null}
                    </>
                  ) : null}
                  <DockButton icon="person-remove" label="Üyeyi odadan çıkar" tone="danger" onPress={() => void removeParticipant(member)} />
                </View>
              ) : null}
            </View>
          ))}
          {isRoomOwner ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void endRoom()}
              style={{ minHeight: 44, justifyContent: "center", marginTop: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: ROOM.danger }}
            >
              <Text style={{ color: "#fff", fontWeight: "800", textAlign: "center" }}>Odayı kapat</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
