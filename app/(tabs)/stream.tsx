import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRoomPalette } from "@/components/network/rooms-theme";
import { useNetworkAuth } from "@/lib/network-auth";
import {
  createStream,
  joinStream,
  leaveStream,
  listStreams,
  moderateStream,
  myStreamStatus,
  sendStreamMessage,
  syncStream,
  type StreamChatMessage,
  type StreamParticipant,
  type StreamSignal,
  type StreamSummary,
} from "@/lib/network-streams";

/**
 * Stream odası sekmesi.
 *
 * - Netrunner seviyesi olmayan kullanıcı yayın açamaz (kapı sunucuda da var).
 * - Yayın ekran paylaşımlı ya da paylaşımsız açılabilir; medya WebRTC ile
 *   doğrudan tarayıcılar arasında akar, sunucu yalnızca sinyalleşir.
 * - Yayıncı: moderatör atama, engelleme, yazma yasağı, mesaj silme.
 *   Moderatör: engelleme, yazma yasağı, mesaj silme (yayıncıya dokunamaz).
 */

const POLL_MS = 2_000;

type WebRtc = {
  pc: RTCPeerConnection;
  remote: MediaStream;
};

export default function StreamScreen() {
  const P = useRoomPalette();
  const { user } = useNetworkAuth();
  const [streams, setStreams] = useState<StreamSummary[]>([]);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [active, setActive] = useState<StreamSummary | null>(null);
  const [role, setRole] = useState<"host" | "moderator" | "viewer">("viewer");
  const [messages, setMessages] = useState<StreamChatMessage[]>([]);
  const [participants, setParticipants] = useState<StreamParticipant[]>([]);
  const [moderators, setModerators] = useState<number[]>([]);
  const [draft, setDraft] = useState("");
  const [title, setTitle] = useState("");
  const [shareScreen, setShareScreen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muteInfo, setMuteInfo] = useState<string | null>(null);

  const lastMessage = useRef(0);
  const lastSignal = useRef(0);
  /** Gönderilecek sinyaller (hedef + tür + yük). */
  const outgoing = useRef<
    Array<{ to: number; type: "offer" | "answer" | "candidate"; payload: string }>
  >([]);
  const peers = useRef(new Map<number, WebRtc>());
  const localRef = useRef<MediaStream | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const roleRef = useRef<"host" | "moderator" | "viewer">("viewer");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const remoteRef = useRef<HTMLVideoElement | null>(null);

  const refreshList = useCallback(async () => {
    try {
      const [list, mine] = await Promise.all([listStreams(), myStreamStatus()]);
      setStreams(list.streams);
      setAllowed(mine.allowed);
    } catch {
      // Liste alınamazsa ekran bozulmaz; sonraki turda yeniden denenir.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshList();
      const timer = setInterval(() => {
        if (!activeIdRef.current) void refreshList();
      }, 5_000);
      return () => clearInterval(timer);
    }, [refreshList]),
  );

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    if (videoRef.current && localStream) {
      videoRef.current.srcObject = localStream;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteRef.current && remoteStream) {
      remoteRef.current.srcObject = remoteStream;
      void remoteRef.current.play().catch(() => undefined);
    }
  }, [remoteStream]);

  const closePeer = useCallback((accountId: number) => {
    const peer = peers.current.get(accountId);
    if (!peer) return;
    peer.pc.close();
    peers.current.delete(accountId);
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const id of [...peers.current.keys()]) closePeer(id);
    setRemoteStream(null);
  }, [closePeer]);

  const stopLocal = useCallback(() => {
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    setLocalStream(null);
  }, []);

  /** Tek bir izleyici için WebRTC bağlantısı kurar (yayıncı tarafı). */
  const offerTo = useCallback(async (accountId: number) => {
    const media = localRef.current;
    if (!media) return;
    if (peers.current.has(accountId)) return;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    peers.current.set(accountId, { pc, remote: new MediaStream() });
    for (const track of media.getTracks()) pc.addTrack(track, media);
    pc.onicecandidate = (event) => {
      if (event.candidate)
        outgoing.current.push({
          to: accountId,
          type: "candidate",
          payload: JSON.stringify(event.candidate),
        });
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    outgoing.current.push({
      to: accountId,
      type: "offer",
      payload: JSON.stringify(pc.localDescription),
    });
  }, []);

  const handleSignal = useCallback(
    async (signal: StreamSignal) => {
      const payload = JSON.parse(signal.payload) as RTCSessionDescriptionInit | RTCIceCandidateInit;
      if (signal.type === "offer") {
        // İzleyici tarafı: yayıncıdan gelen teklifi yanıtlar.
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        const remote = new MediaStream();
        peers.current.set(signal.from, { pc, remote });
        setRemoteStream(remote);
        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((track) => remote.addTrack(track));
          setRemoteStream(new MediaStream(remote.getTracks()));
        };
        pc.onicecandidate = (event) => {
          if (event.candidate)
            outgoing.current.push({
              to: signal.from,
              type: "candidate",
              payload: JSON.stringify(event.candidate),
            });
        };
        await pc.setRemoteDescription(payload as RTCSessionDescriptionInit);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        outgoing.current.push({
          to: signal.from,
          type: "answer",
          payload: JSON.stringify(pc.localDescription),
        });
        return;
      }
      const peer = peers.current.get(signal.from);
      if (!peer) return;
      if (signal.type === "answer") {
        await peer.pc.setRemoteDescription(payload as RTCSessionDescriptionInit);
        return;
      }
      await peer.pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => undefined);
    },
    [],
  );

  // Sohbet + katılımcı + sinyal akışı (tek istek).
  useEffect(() => {
    if (!active) return;
    let running = true;
    const tick = async () => {
      try {
        const signals = outgoing.current;
        outgoing.current = [];
        const result = await syncStream(active.id, {
          afterMessage: lastMessage.current,
          afterSignal: lastSignal.current,
          signals,
        });
        if (!running) return;
        if (result.messages.length > 0) {
          lastMessage.current = result.messages[result.messages.length - 1]!.id;
          setMessages((current) => {
            const seen = new Set(current.map((item) => item.id));
            const next = [...current, ...result.messages.filter((item) => !seen.has(item.id))];
            return next.slice(-300);
          });
        }
        for (const signal of result.signals) {
          lastSignal.current = Math.max(lastSignal.current, signal.id);
          await handleSignal(signal).catch(() => undefined);
        }
        setParticipants(result.participants);
        setModerators(result.moderators);
        setRole(result.myRole);
        if (!result.live) {
          setError("Yayın sona erdi.");
          setActive(null);
          activeIdRef.current = null;
          closeAllPeers();
          stopLocal();
        }
      } catch {
        // Ağ hatası: sonraki turda yeniden denenir.
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), POLL_MS);
    return () => {
      running = false;
      clearInterval(timer);
    };
  }, [active, closeAllPeers, handleSignal, stopLocal]);

  const startStream = async () => {
    setError(null);
    if (title.trim().length < 2) {
      setError("Yayın başlığı en az 2 karakter olmalı.");
      return;
    }
    setBusy(true);
    try {
      const media = shareScreen
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
        : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localRef.current = media;
      setLocalStream(media);
      const created = await createStream({
        title: title.trim(),
        hasVideo: true,
        hasScreenShare: shareScreen,
      });
      activeIdRef.current = created.stream.id;
      lastMessage.current = 0;
      lastSignal.current = 0;
      setMessages([]);
      setRole("host");
      setActive(created.stream);
      setTitle("");
    } catch (cause) {
      stopLocal();
      const message = cause instanceof Error ? cause.message : "Yayın başlatılamadı.";
      setError(message.includes("premium") ? "Yayın açmak için netrunner seviyesi gerekir." : message);
    } finally {
      setBusy(false);
    }
  };

  const watch = async (stream: StreamSummary) => {
    setError(null);
    try {
      await joinStream(stream.id);
      activeIdRef.current = stream.id;
      lastMessage.current = 0;
      lastSignal.current = 0;
      setMessages([]);
      setRole("viewer");
      setActive(stream);
    } catch {
      setError("Yayına katılınamadı.");
    }
  };

  const stopWatching = async () => {
    if (!active) return;
    const id = active.id;
    setActive(null);
    activeIdRef.current = null;
    closeAllPeers();
    stopLocal();
    setMessages([]);
    setParticipants([]);
    await leaveStream(id).catch(() => undefined);
    void refreshList();
  };

  const send = async () => {
    if (!active || !draft.trim()) return;
    const text = draft.trim();
    setDraft("");
    try {
      const result = await sendStreamMessage(active.id, text);
      lastMessage.current = Math.max(lastMessage.current, result.message.id);
      setMessages((current) =>
        current.some((item) => item.id === result.message.id) ? current : [...current, result.message],
      );
      setMuteInfo(null);
    } catch (cause) {
      const raw = cause instanceof Error ? cause.message : "";
      if (raw.includes("stream_muted")) {
        const seconds = Number(raw.split("stream_muted:")[1] ?? 0);
        setMuteInfo(
          seconds > 0
            ? `Yazma hakkınız kapatıldı (${Math.ceil(seconds / 60)} dk).`
            : "Yazma hakkınız kapatıldı.",
        );
      } else if (raw.includes("stream_banned")) {
        setMuteInfo("Bu yayının sohbetinden engellendiniz.");
      } else {
        setMuteInfo("Mesaj gönderilemedi.");
      }
    }
  };

  const moderate = async (
    action: "promote" | "demote" | "ban" | "unban" | "mute" | "unmute" | "delete_message",
    input: { accountId?: number; messageId?: number; seconds?: number },
  ) => {
    if (!active) return;
    try {
      await moderateStream(active.id, { action, ...input });
    } catch (cause) {
      const raw = cause instanceof Error ? cause.message : "";
      setError(raw.includes("staff") ? "Yayıncı ve yönetim üyeleri moderasyona tabi değildir." : "İşlem yapılamadı.");
    }
  };

  // Yayıncı, yeni katılan herkese teklif gönderir.
  useEffect(() => {
    if (role !== "host" || !active) return;
    for (const participant of participants) {
      if (participant.id === user?.id) continue;
      if (peers.current.has(participant.id)) continue;
      void offerTo(participant.id).catch(() => undefined);
    }
  }, [participants, role, active, offerTo, user?.id]);

  const isStaff = role === "host" || role === "moderator";

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <MaterialIcons name="sensors" size={22} color={P.accent} />
          <Text style={{ color: P.text, fontSize: 20, fontWeight: "800" }}>Stream Odası</Text>
        </View>

        {error ? (
          <Text style={{ color: P.danger, fontSize: 13 }}>{error}</Text>
        ) : null}

        {!active ? (
          <>
            <View
              style={{
                backgroundColor: P.panel,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: P.line,
                padding: 14,
                gap: 10,
              }}
            >
              <Text style={{ color: P.text, fontWeight: "700" }}>Yayın aç</Text>
              {allowed === false ? (
                <Text style={{ color: P.muted, fontSize: 13 }}>
                  Yayın açmak yalnızca netrunner seviyesi premium üyelere açıktır.
                </Text>
              ) : (
                <>
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="Yayın başlığı"
                    placeholderTextColor={P.muted}
                    style={{
                      backgroundColor: P.panel2,
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      color: P.text,
                    }}
                  />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => setShareScreen(true)}
                      style={{
                        flex: 1,
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: shareScreen ? P.accent : P.panel2,
                      }}
                    >
                      <Text style={{ color: shareScreen ? "#fff" : P.text, textAlign: "center", fontWeight: "700" }}>
                        Ekran paylaşımı
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setShareScreen(false)}
                      style={{
                        flex: 1,
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: shareScreen ? P.panel2 : P.accent,
                      }}
                    >
                      <Text style={{ color: shareScreen ? P.text : "#fff", textAlign: "center", fontWeight: "700" }}>
                        Kamera
                      </Text>
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => void startStream()}
                    disabled={busy}
                    style={{
                      backgroundColor: P.accent,
                      borderRadius: 10,
                      padding: 12,
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ color: "#fff", textAlign: "center", fontWeight: "800" }}>
                      {busy ? "Başlatılıyor…" : "Yayını başlat"}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>

            <Text style={{ color: P.text, fontWeight: "700" }}>Canlı yayınlar</Text>
            {streams.length === 0 ? (
              <Text style={{ color: P.muted, fontSize: 13 }}>Şu anda canlı yayın yok.</Text>
            ) : (
              streams.map((stream) => (
                <Pressable
                  key={stream.id}
                  onPress={() => void watch(stream)}
                  style={{
                    backgroundColor: P.panel,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: P.line,
                    padding: 12,
                    gap: 4,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        backgroundColor: P.live,
                        borderRadius: 4,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                      }}
                    >
                      <Text style={{ color: "#04120a", fontSize: 10, fontWeight: "800" }}>CANLI</Text>
                    </View>
                    <Text style={{ color: P.text, fontWeight: "700", flexShrink: 1 }} numberOfLines={1}>
                      {stream.title}
                    </Text>
                  </View>
                  <Text style={{ color: P.muted, fontSize: 12 }}>
                    {stream.hostName} · {stream.category} · {stream.viewers} izleyici
                    {stream.hasScreenShare ? " · ekran" : " · kamera"}
                  </Text>
                </Pressable>
              ))
            )}
          </>
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexShrink: 1 }}>
                <Text style={{ color: P.text, fontWeight: "800", fontSize: 16 }} numberOfLines={1}>
                  {active.title}
                </Text>
                <Text style={{ color: P.muted, fontSize: 12 }}>
                  {active.hostName} · {participants.length} kişi ·{" "}
                  {role === "host" ? "yayıncı" : role === "moderator" ? "moderatör" : "izleyici"}
                </Text>
              </View>
              <Pressable
                onPress={() => void stopWatching()}
                style={{ backgroundColor: P.panel2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}
              >
                <Text style={{ color: P.text, fontWeight: "700" }}>
                  {role === "host" ? "Yayını bitir" : "Ayrıl"}
                </Text>
              </Pressable>
            </View>

            <View
              style={{
                backgroundColor: "#000",
                borderRadius: 14,
                overflow: "hidden",
                minHeight: 220,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {Platform.OS === "web" ? (
                role === "host" ? (
                  // eslint-disable-next-line react/no-unknown-property
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{ width: "100%", maxHeight: 420, backgroundColor: "#000" }}
                  />
                ) : remoteStream ? (
                  // eslint-disable-next-line react/no-unknown-property
                  <video
                    ref={remoteRef}
                    autoPlay
                    playsInline
                    style={{ width: "100%", maxHeight: 420, backgroundColor: "#000" }}
                  />
                ) : (
                  <View style={{ padding: 24, alignItems: "center", gap: 8 }}>
                    <ActivityIndicator color={P.accent} />
                    <Text style={{ color: "#9aa4b2", fontSize: 13 }}>Yayın bağlanıyor…</Text>
                  </View>
                )
              ) : (
                <Text style={{ color: "#9aa4b2", padding: 24, textAlign: "center", fontSize: 13 }}>
                  Canlı görüntü şu anda yalnızca web tarayıcısında oynatılır. Sohbet ve moderasyon
                  her platformda çalışır.
                </Text>
              )}
            </View>

            {isStaff ? (
              <View
                style={{
                  backgroundColor: P.panel,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: P.line,
                  padding: 12,
                  gap: 8,
                }}
              >
                <Text style={{ color: P.text, fontWeight: "700" }}>
                  {role === "host" ? "Yayıncı paneli" : "Moderatör paneli"}
                </Text>
                {participants
                  .filter((participant) => participant.id !== user?.id)
                  .map((participant) => {
                    const isMod = moderators.includes(participant.id);
                    const muted = participant.mutedUntil > Date.now();
                    const protectedUser =
                      participant.role === "host" ||
                      (role === "moderator" && participant.role === "moderator");
                    return (
                      <View
                        key={participant.id}
                        style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}
                      >
                        <Text style={{ color: P.text, fontSize: 13, flexGrow: 1 }} numberOfLines={1}>
                          {participant.displayName}
                          {isMod ? " (mod)" : ""}
                          {muted ? " · susturuldu" : ""}
                        </Text>
                        {protectedUser ? (
                          <Text style={{ color: P.muted, fontSize: 11 }}>korumalı</Text>
                        ) : (
                          <>
                            {role === "host" ? (
                              <Pressable
                                onPress={() =>
                                  void moderate(isMod ? "demote" : "promote", {
                                    accountId: participant.id,
                                  })
                                }
                                style={{ backgroundColor: P.panel2, borderRadius: 8, padding: 6 }}
                              >
                                <Text style={{ color: P.text, fontSize: 11 }}>
                                  {isMod ? "Modu al" : "Mod yap"}
                                </Text>
                              </Pressable>
                            ) : null}
                            <Pressable
                              onPress={() =>
                                void moderate(muted ? "unmute" : "mute", {
                                  accountId: participant.id,
                                  seconds: 600,
                                })
                              }
                              style={{ backgroundColor: P.panel2, borderRadius: 8, padding: 6 }}
                            >
                              <Text style={{ color: P.text, fontSize: 11 }}>
                                {muted ? "Yazmayı aç" : "Yazmayı kapat"}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void moderate("ban", { accountId: participant.id })}
                              style={{ backgroundColor: P.danger, borderRadius: 8, padding: 6 }}
                            >
                              <Text style={{ color: "#fff", fontSize: 11 }}>Engelle</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    );
                  })}
                {participants.length <= 1 ? (
                  <Text style={{ color: P.muted, fontSize: 12 }}>Henüz izleyici yok.</Text>
                ) : null}
              </View>
            ) : null}

            <View
              style={{
                backgroundColor: P.panel,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: P.line,
                padding: 12,
                gap: 8,
                minHeight: 200,
              }}
            >
              <Text style={{ color: P.text, fontWeight: "700" }}>Sohbet</Text>
              {messages.length === 0 ? (
                <Text style={{ color: P.muted, fontSize: 12 }}>İlk mesajı siz yazın.</Text>
              ) : (
                messages.map((message) => (
                  <View key={message.id} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
                    <Text
                      style={{
                        color: message.role === "host" ? P.accent : message.role === "moderator" ? P.live : P.muted,
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      {message.name}
                      {message.role === "host" ? " ★" : message.role === "moderator" ? " ⚙" : ""}
                    </Text>
                    <Text
                      style={{
                        color: message.deleted ? P.muted : P.text,
                        fontSize: 13,
                        flexShrink: 1,
                        fontStyle: message.deleted ? "italic" : "normal",
                      }}
                    >
                      {message.deleted ? "mesaj silindi" : message.text}
                    </Text>
                    {isStaff && !message.deleted && message.role !== "host" && message.role !== "moderator" ? (
                      <Pressable onPress={() => void moderate("delete_message", { messageId: message.id })}>
                        <MaterialIcons name="delete-outline" size={16} color={P.muted} />
                      </Pressable>
                    ) : null}
                  </View>
                ))
              )}
              {muteInfo ? <Text style={{ color: P.danger, fontSize: 12 }}>{muteInfo}</Text> : null}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={() => void send()}
                  placeholder="Mesaj yaz…"
                  placeholderTextColor={P.muted}
                  maxLength={500}
                  style={{
                    flex: 1,
                    backgroundColor: P.panel2,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    color: P.text,
                  }}
                />
                <Pressable
                  onPress={() => void send()}
                  style={{ backgroundColor: P.accent, borderRadius: 10, paddingHorizontal: 14, justifyContent: "center" }}
                >
                  <Text style={{ color: "#fff", fontWeight: "800" }}>Gönder</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
