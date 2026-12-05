import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCView,
  mediaDevices,
} from "react-native-webrtc";
import type { MediaStream } from "react-native-webrtc";
import {
  NetworkButton,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { NetworkAvatar } from "@/components/network/NetworkUI";
import { apiErrorMessage } from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { playNetworkEffect } from "@/lib/network-effects";
import {
  joinRoom,
  createRoomHighlight,
  getRoomHighlights,
  getRoomIceServers,
  leaveRoom,
  listRooms,
  syncRoom,
  setRoomParticipantMedia,
  kickRoomParticipant,
  closeRoom,
  type IncomingSignal,
  type OutgoingSignal,
  type RoomMember,
  type RoomSummary,
  type RoomHighlight,
} from "@/lib/network-rooms";
import { safeBack } from "@/lib/safe-back";

const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
type Peer = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[] };
type NativePeerEventConnection = {
  addEventListener(type: "connectionstatechange", listener: () => void): void;
  addEventListener(
    type: "icecandidate" | "track",
    listener: (event: {
      candidate?: { toJSON: () => RTCIceCandidateInit } | null;
      streams?: MediaStream[];
    }) => void,
  ): void;
};

function NativeStreamTile({
  stream,
  label,
  colors,
  video,
  mirrored = false,
}: {
  stream: MediaStream | null;
  label: string;
  colors: ReturnType<typeof useNetworkTheme>["colors"];
  video: boolean;
  mirrored?: boolean;
}) {
  const showVideo = video && !!stream?.getVideoTracks().length;
  return (
    <View style={{ minHeight: 185, flex: 1, borderRadius: 18, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}>
      {showVideo && stream ? (
        <RTCView streamURL={stream.toURL()} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} objectFit="cover" mirror={mirrored} />
      ) : (
        <NetworkAvatar name={label} mediaId={null} size={70} />
      )}
      <View style={{ position: "absolute", left: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: "rgba(10,12,20,.76)" }}>
        <Text style={{ color: "#fff", fontWeight: "700" }}>{label}</Text>
      </View>
    </View>
  );
}

export default function NativeRoomScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const roomId = String(rawId ?? "");
  const myId = user?.id ?? 0;
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [phase, setPhase] = useState<"ask" | "joining" | "live" | "closed">("ask");
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [remote, setRemote] = useState<Record<number, MediaStream>>({});
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState("");
  const [highlightBody, setHighlightBody] = useState("");
  const [highlights, setHighlights] = useState<RoomHighlight[]>([]);
  const localRef = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<number, Peer>());
  const iceServers = useRef<RTCIceServer[]>(ICE_SERVERS);
  const outbox = useRef<OutgoingSignal[]>([]);
  const lastSignal = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(true);
  const kind = useRef<"voice" | "video" | "text">("voice");

  useEffect(() => {
    let active = true;
    listRooms().then(({ rooms }) => {
      if (!active) return;
      const current = rooms.find((item) => item.id === roomId);
      if (!current) setPhase("closed");
      else {
        setRoom(current);
        kind.current = current.kind;
      }
    }).catch((cause) => {
      if (active) setError(apiErrorMessage(cause, "Oda bilgisi alınamadı."));
    });
    return () => { active = false; };
  }, [roomId]);

  useEffect(() => {
    let active = true;
    getRoomHighlights(roomId)
      .then(({ highlights: saved }) => { if (active) setHighlights(saved); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [roomId]);

  const closePeer = useCallback((accountId: number) => {
    const peer = peers.current.get(accountId);
    if (peer) {
      peer.pc.close();
      peers.current.delete(accountId);
    }
    setRemote((current) => {
      if (!current[accountId]) return current;
      const next = { ...current };
      delete next[accountId];
      return next;
    });
  }, []);

  const createPeer = useCallback((accountId: number): Peer => {
    const pc = new RTCPeerConnection({ iceServers: iceServers.current });
    const peer = { pc, pending: [] as RTCIceCandidateInit[] };
    const stream = localRef.current;
    stream?.getTracks().forEach((track) => pc.addTrack(track, stream));
    const eventConnection = pc as unknown as NativePeerEventConnection;
    eventConnection.addEventListener("icecandidate", (event) => {
      if (event.candidate) outbox.current.push({ to: accountId, type: "candidate", payload: JSON.stringify(event.candidate.toJSON()) });
    });
    eventConnection.addEventListener("track", (event) => {
      const incoming = event.streams?.[0];
      if (incoming) setRemote((current) => ({ ...current, [accountId]: incoming }));
    });
    eventConnection.addEventListener("connectionstatechange", () => {
      // Remove only terminally failed connections; room sync will renegotiate them.
      if (pc.connectionState === "failed") closePeer(accountId);
    });
    peers.current.set(accountId, peer);
    return peer;
  }, [closePeer]);

  const offerTo = useCallback(async (accountId: number) => {
    const peer = createPeer(accountId);
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    outbox.current.push({ to: accountId, type: "offer", payload: JSON.stringify(peer.pc.localDescription) });
  }, [createPeer]);

  const handleSignal = useCallback(async (signal: IncomingSignal) => {
    const description = JSON.parse(signal.payload) as {
      sdp?: string;
      type?: string | null;
      candidate?: string;
      sdpMLineIndex?: number | null;
      sdpMid?: string | null;
    };
    if (signal.type === "offer") {
      if (!description.sdp || !description.type) return;
      closePeer(signal.from);
      const peer = createPeer(signal.from);
      await peer.pc.setRemoteDescription(new RTCSessionDescription({ sdp: description.sdp, type: description.type }));
      for (const candidate of peer.pending.splice(0)) await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      outbox.current.push({ to: signal.from, type: "answer", payload: JSON.stringify(peer.pc.localDescription) });
      return;
    }
    const peer = peers.current.get(signal.from);
    if (!peer) return;
    if (signal.type === "answer") {
      if (!description.sdp || !description.type) return;
      if (peer.pc.signalingState === "have-local-offer") {
        await peer.pc.setRemoteDescription(new RTCSessionDescription({ sdp: description.sdp, type: description.type }));
        for (const candidate of peer.pending.splice(0)) await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
      }
    } else if (peer.pc.remoteDescription) {
      await peer.pc.addIceCandidate(new RTCIceCandidate(description as RTCIceCandidateInit)).catch(() => undefined);
    } else {
      peer.pending.push(description as RTCIceCandidateInit);
    }
  }, [closePeer, createPeer]);

  const cleanup = useCallback(() => {
    stopped.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    for (const id of [...peers.current.keys()]) closePeer(id);
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    setLocal(null);
    setRemote({});
  }, [closePeer]);

  const loop = useCallback(async () => {
    if (stopped.current) return;
    try {
      const signals = outbox.current.splice(0, 60);
      const result = await syncRoom(roomId, lastSignal.current, signals);
      if (stopped.current) return;
      setMembers(result.participants);
      const self = result.participants.find((member) => member.id === myId);
      if (self?.forcedAudioOff) {
        localRef.current?.getAudioTracks().forEach((track) => { track.enabled = false; });
        setMicOn(false);
      }
      if (self?.forcedVideoOff) {
        localRef.current?.getVideoTracks().forEach((track) => { track.enabled = false; });
        setCamOn(false);
      }
      const present = new Set(result.participants.map((member) => member.id));
      for (const id of [...peers.current.keys()]) if (!present.has(id)) closePeer(id);
      for (const signal of result.signals) {
        lastSignal.current = Math.max(lastSignal.current, signal.id);
        await handleSignal(signal).catch(() => undefined);
      }
      if (kind.current !== "text") for (const member of result.participants) {
        if (member.id !== myId && myId < member.id && !peers.current.has(member.id)) await offerTo(member.id).catch(() => undefined);
      }
    } catch (cause) {
      const code = apiErrorMessage(cause, "");
      if (code === "room_not_found" || code === "not_in_room") {
        cleanup();
        setPhase("closed");
        return;
      }
    }
    if (!stopped.current) timer.current = setTimeout(() => void loop(), 1200);
  }, [roomId, myId, closePeer, handleSignal, offerTo, cleanup]);

  const enter = async () => {
    if (busy || phase === "live") return;
    setBusy(true);
    setError(null);
    setPhase("joining");
    try {
      const joined = await joinRoom(roomId);
      const ice = await getRoomIceServers().catch(() => null);
      iceServers.current = ice?.iceServers ?? ICE_SERVERS;
      setRoom(joined.room);
      setMembers(joined.room.participants);
      kind.current = joined.room.kind;
      if (joined.room.kind !== "text") {
        const stream = await mediaDevices.getUserMedia({ audio: true, video: joined.room.kind === "video" });
        localRef.current = stream;
        setLocal(stream);
        setMicOn(true);
        setCamOn(stream.getVideoTracks().length > 0);
      }
      stopped.current = false;
      lastSignal.current = 0;
      setPhase("live");
      playNetworkEffect("room-enter");
      void loop();
    } catch (cause) {
      cleanup();
      await leaveRoom(roomId).catch(() => undefined);
      setPhase("ask");
      setError(apiErrorMessage(cause, "Odaya katılınamadı. Kamera/mikrofon iznini kontrol edin."));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    cleanup();
    playNetworkEffect("room-exit");
    await leaveRoom(roomId).catch(() => undefined);
    router.replace("/(tabs)/rooms" as never);
  };

  const saveHighlight = async () => {
    if (busy || !highlightTitle.trim() || !highlightBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createRoomHighlight(roomId, highlightTitle.trim(), highlightBody.trim());
      const result = await getRoomHighlights(roomId);
      setHighlights(result.highlights);
      setHighlightTitle("");
      setHighlightBody("");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Oda notu kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => () => {
    if (!stopped.current) {
      cleanup();
      void leaveRoom(roomId).catch(() => undefined);
    }
  }, [cleanup, roomId]);

  const toggleMic = () => {
    const self = members.find((member) => member.id === myId);
    const next = !micOn && !self?.forcedAudioOff;
    localRef.current?.getAudioTracks().forEach((track) => { track.enabled = next; });
    setMicOn(next);
  };
  const toggleCam = () => {
    const self = members.find((member) => member.id === myId);
    const next = !camOn && !self?.forcedVideoOff;
    localRef.current?.getVideoTracks().forEach((track) => { track.enabled = next; });
    setCamOn(next);
  };

  const canManageRoom = room?.createdBy === myId || user?.role === "admin" || user?.role === "owner";
  const manageMemberMedia = async (member: RoomMember, media: "audio" | "video") => {
    try {
      const result = await setRoomParticipantMedia(roomId, member.id, media === "audio"
        ? { audioOff: !member.forcedAudioOff }
        : { videoOff: !member.forcedVideoOff });
      setMembers((current) => current.map((item) => item.id === member.id ? { ...item, ...result.participant } : item));
    } catch (cause) { setError(apiErrorMessage(cause, "Katılımcı ayarı değiştirilemedi.")); }
  };
  const removeMember = async (member: RoomMember) => {
    try {
      await kickRoomParticipant(roomId, member.id);
      closePeer(member.id);
      setMembers((current) => current.filter((item) => item.id !== member.id));
    } catch (cause) { setError(apiErrorMessage(cause, "Katılımcı odadan çıkarılamadı.")); }
  };
  const endRoom = async () => {
    try { await closeRoom(roomId); cleanup(); setPhase("closed"); }
    catch (cause) { setError(apiErrorMessage(cause, "Oda kapatılamadı.")); }
  };

  return (
    <NetworkScreen scroll>
      <NetworkHeader title={room?.name ?? "Arama"} onBack={() => { void leave(); }} />
      <NetworkInlineMessage message={error} />
      {phase === "closed" ? <Text style={{ color: colors.muted }}>Bu oda sona erdi. Katılımcıların bıraktığı notlar burada saklanır.</Text> : null}
      {phase === "closed" && highlights.map((item) => (
        <View key={item.id} style={{ padding: 14, marginTop: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: "800" }}>{item.title}</Text>
          <Text style={{ color: colors.muted, marginTop: 4 }}>{item.body}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>{item.creatorName} · {new Date(item.createdAt).toLocaleString("tr-TR")}</Text>
        </View>
      ))}
      {phase === "ask" || phase === "joining" ? (
        <View style={{ gap: 14, paddingVertical: 20 }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>{room?.kind === "video" ? "Görüntülü görüşmeye" : "Sesli görüşmeye"} katılmak üzeresin.</Text>
          <Text style={{ color: colors.muted }}>Katılınca cihazının mikrofonu{room?.kind === "video" ? " ve kamerası" : ""} açılır. İzinleri cihazında yönetebilirsin.</Text>
          <NetworkButton label={room?.kind === "text" ? "Kanala katıl" : "Aramaya katıl"} onPress={() => void enter()} loading={busy} />
        </View>
      ) : null}
      {phase === "live" ? (
        <View style={{ flex: 1, gap: 14, paddingBottom: 24 }}>
          <Text style={{ color: colors.muted }}>{members.length} / {room?.max ?? 6} katılımcı</Text>
          {kind.current === "text" ? (
            <Text style={{ color: colors.muted }}>Bu metin kanalıdır; mesajlaşma kulüp kanal ekranında yapılır.</Text>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 12, flexGrow: 1 }}>
              <NativeStreamTile stream={local} label={`${user?.displayName ?? "Sen"} · ${micOn ? "Mikrofon açık" : "Sessiz"}`} colors={colors} video={kind.current === "video"} mirrored />
              {members.filter((member) => member.id !== myId).map((member) => (
                <NativeStreamTile key={member.id} stream={remote[member.id] ?? null} label={member.displayName} colors={colors} video={kind.current === "video"} />
              ))}
            </ScrollView>
          )}
          {canManageRoom && members.some((member) => member.id !== myId) ? <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: "900" }}>Katılımcı yönetimi</Text>
            {members.filter((member) => member.id !== myId).map((member) => <View key={member.id} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text numberOfLines={1} style={{ color: colors.text, flex: 1, fontWeight: "700" }}>{member.displayName}</Text>
              {kind.current !== "text" ? <Pressable accessibilityRole="button" accessibilityLabel={member.forcedAudioOff ? "Katılımcının mikrofon kilidini kaldır" : "Katılımcının mikrofonunu kapat"} onPress={() => void manageMemberMedia(member, "audio")} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}><MaterialIcons name={member.forcedAudioOff ? "mic" : "mic-off"} size={21} color={member.forcedAudioOff ? colors.accent : colors.text} /></Pressable> : null}
              {kind.current === "video" ? <Pressable accessibilityRole="button" accessibilityLabel={member.forcedVideoOff ? "Katılımcının kamera kilidini kaldır" : "Katılımcının kamerasını kapat"} onPress={() => void manageMemberMedia(member, "video")} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}><MaterialIcons name={member.forcedVideoOff ? "videocam" : "videocam-off"} size={21} color={member.forcedVideoOff ? colors.accent : colors.text} /></Pressable> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Katılımcıyı odadan çıkar" onPress={() => void removeMember(member)} style={{ minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="person-remove" size={21} color={colors.error} /></Pressable>
            </View>)}
            <NetworkButton label="Odayı kapat" kind="danger" onPress={() => void endRoom()} />
          </View> : null}
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 12 }}>
            {kind.current !== "text" ? <Pressable accessibilityRole="button" accessibilityLabel={micOn ? "Mikrofonu kapat" : "Mikrofonu aç"} onPress={toggleMic} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: micOn ? colors.surface : colors.error, alignItems: "center", justifyContent: "center" }}><MaterialIcons name={micOn ? "mic" : "mic-off"} size={24} color={colors.text} /></Pressable> : null}
            {kind.current === "video" ? <Pressable accessibilityRole="button" accessibilityLabel={camOn ? "Kamerayı kapat" : "Kamerayı aç"} onPress={toggleCam} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: camOn ? colors.surface : colors.error, alignItems: "center", justifyContent: "center" }}><MaterialIcons name={camOn ? "videocam" : "videocam-off"} size={24} color={colors.text} /></Pressable> : null}
            <NetworkButton label="Görüşmeyi bitir" kind="danger" onPress={() => void leave()} />
          </View>
          <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>Odadan bir not bırak</Text>
            <TextInput value={highlightTitle} onChangeText={setHighlightTitle} maxLength={100} placeholder="Başlık" placeholderTextColor={colors.muted} style={{ minHeight: 42, paddingHorizontal: 12, borderRadius: 10, color: colors.text, backgroundColor: colors.background }} />
            <TextInput value={highlightBody} onChangeText={setHighlightBody} maxLength={1000} multiline placeholder="Karar, bağlantı veya hatırlatma" placeholderTextColor={colors.muted} style={{ minHeight: 70, padding: 12, borderRadius: 10, color: colors.text, backgroundColor: colors.background, textAlignVertical: "top" }} />
            <NetworkButton label="Katılımcılarla paylaş" onPress={() => void saveHighlight()} loading={busy} disabled={!highlightTitle.trim() || !highlightBody.trim()} />
          </View>
        </View>
      ) : null}
    </NetworkScreen>
  );
}
