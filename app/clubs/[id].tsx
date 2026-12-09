import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, Platform } from "react-native";
import type { NetworkClubPrompt, NetworkClubEvent } from "@shared/network";
import {
  NetworkButton,
  NetworkField,
  NetworkHeader,
  NetworkImage,
  NetworkInlineMessage,
  NetworkConfirm,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  createClubChannel,
  createClubPrompt,
  pickedAssetToBase64,
  uploadMedia,
  deleteClub,
  deleteClubChannel,
  deleteClubChannelMessage,
  createClubEvent,
  deleteClubEvent,
  getClubEvents,
  rsvpClubEvent,
  answerClubPrompt,
  getClub,
  getClubChannelMessages,
  getClubPrompt,
  joinClub,
  removeClubMember,
  sendClubChannelMessage,
  setClubMemberRole,
  updateClub,
  updateClubChannel,
  type NetworkClub,
  type NetworkClubChannel,
  type NetworkClubMessage,
  type NetworkClubMember,
} from "@/lib/network-api";
import { createRoom } from "@/lib/network-rooms";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import { NetworkDateTimePicker } from "@/components/network/NetworkDateTimePicker";
import { combineLocalDateAndTime, isValidEventTime } from "@/lib/event-date-time";
import { blobToImageMedia } from "@/lib/network-media-helpers";
import { pickFileWeb } from "@/lib/web-file";
import { BYTES_PER_MB, MAX_POST_IMAGE_BYTES } from "@shared/media-limits";

export default function ClubScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const clubId = Number(id);
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [club, setClub] = useState<NetworkClub | null>(null);
  const [channels, setChannels] = useState<NetworkClubChannel[]>([]);
  const [members, setMembers] = useState<NetworkClubMember[]>([]);
  const [events, setEvents] = useState<NetworkClubEvent[]>([]);
  const [channel, setChannel] = useState<NetworkClubChannel | null>(null);
  const [messages, setMessages] = useState<NetworkClubMessage[]>([]);
  const [deleteMessageTarget, setDeleteMessageTarget] = useState<number | null>(null);
  const messagesRef = useRef<NetworkClubMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelKind, setNewChannelKind] = useState<"text" | "voice" | "video">("text");
  const [newChannelCategory, setNewChannelCategory] = useState("Genel");
  const [newChannelAccess, setNewChannelAccess] = useState<"member" | "moderator" | "owner">("member");
  const [editChannelId, setEditChannelId] = useState<number | null>(null);
  const [editChannelName, setEditChannelName] = useState("");
  const [editChannelCategory, setEditChannelCategory] = useState("");
  const [editChannelAccess, setEditChannelAccess] = useState<"member" | "moderator" | "owner">("member");
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRoomPanel, setShowRoomPanel] = useState(false);
  const [showEventsPanel, setShowEventsPanel] = useState(false);
  const [weeklyPrompt, setWeeklyPrompt] = useState<NetworkClubPrompt | null>(null);
  const [promptTitle, setPromptTitle] = useState("");
  const [promptBody, setPromptBody] = useState("");
  const [promptAnswer, setPromptAnswer] = useState("");
  const [clubName, setClubName] = useState("");
  const [clubDescription, setClubDescription] = useState("");
  const [clubPassword, setClubPassword] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventDate, setEventDate] = useState<Date | null>(null);
  const [eventTime, setEventTime] = useState<string | null>(null);
  const [eventImageAsset, setEventImageAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [eventImageFile, setEventImageFile] = useState<File | null>(null);
  const [eventImagePreview, setEventImagePreview] = useState<string | null>(null);
  const [eventImageBusy, setEventImageBusy] = useState(false);
  const [clearClubPassword, setClearClubPassword] = useState(false);
  const [joinPassword, setJoinPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { width } = useWindowDimensions();
  const wideWeb = Platform.OS === "web" && width >= 1000;

  const clearEventImage = () => {
    if (eventImageFile && eventImagePreview) URL.revokeObjectURL(eventImagePreview);
    setEventImageAsset(null);
    setEventImageFile(null);
    setEventImagePreview(null);
  };

  const pickEventImage = async () => {
    setError(null);
    setEventImageBusy(true);
    try {
      if (Platform.OS === "web") {
        const file = await pickFileWeb("image/jpeg,image/png,image/webp,image/gif");
        if (!file) return;
        if (file.size > MAX_POST_IMAGE_BYTES) {
          setError(`Görsel en fazla ${Math.round(MAX_POST_IMAGE_BYTES / BYTES_PER_MB)} MB olabilir.`);
          return;
        }
        if (eventImageFile && eventImagePreview) URL.revokeObjectURL(eventImagePreview);
        setEventImageAsset(null);
        setEventImageFile(file);
        setEventImagePreview(URL.createObjectURL(file));
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
        selectionLimit: 1,
        base64: true,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_POST_IMAGE_BYTES) {
        setError(`Görsel en fazla ${Math.round(MAX_POST_IMAGE_BYTES / BYTES_PER_MB)} MB olabilir.`);
        return;
      }
      if (eventImageFile && eventImagePreview) URL.revokeObjectURL(eventImagePreview);
      setEventImageFile(null);
      setEventImageAsset(asset);
      setEventImagePreview(asset.uri);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Etkinlik görseli seçilemedi."));
    } finally {
      setEventImageBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!Number.isSafeInteger(clubId) || clubId <= 0) return;
    try {
      let result = await getClub(clubId);
      if (!result.role && result.club.locked) {
        setClub(result.club);
        setClubName(result.club.name);
        setClubDescription(result.club.description);
        setChannels([]);
        setMembers([]);
        setNeedsPassword(true);
        return;
      }
      if (!result.role) {
        await joinClub(clubId);
        result = await getClub(clubId);
      }
      setNeedsPassword(false);
      setClub(result.club);
      setClubName(result.club.name);
      setClubDescription(result.club.description);
      setChannels(result.channels);
      setMembers(result.members);
      try { setEvents((await getClubEvents(clubId)).events); } catch { setEvents([]); }
      setChannel((current) => result.channels.find((item) => item.id === current?.id) ?? result.channels.find((item) => item.kind === "text") ?? result.channels[0] ?? null);
      try { setWeeklyPrompt((await getClubPrompt(clubId)).prompt); } catch { setWeeklyPrompt(null); }
    } catch (cause) { setError(apiErrorMessage(cause, "Kulüp açılamadı.")); }
  }, [clubId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const loadMessages = useCallback(async (channelId: number) => {
    try {
      const after = messagesRef.current.at(-1)?.id ?? 0;
      const result = await getClubChannelMessages(channelId, after);
      if (result.messages.length) setMessages((current) => {
        const known = new Set(current.map((message) => message.id));
        const merged = [...current, ...result.messages.filter((message) => !known.has(message.id))].slice(-200);
        messagesRef.current = merged;
        return merged;
      });
    } catch { setError("Kanal mesajları yüklenemedi."); }
  }, []);
  useEffect(() => {
    setMessages([]);
    messagesRef.current = [];
    if (!channel || channel.kind !== "text") return;
    let active = true;
    void loadMessages(channel.id);
    const timer = setInterval(() => { if (active) void loadMessages(channel.id); }, 2500);
    return () => { active = false; clearInterval(timer); };
  }, [channel?.id, channel?.kind, loadMessages]);

  const send = async () => {
    const body = draft.trim();
    if (!channel || !body || busy) return;
    setBusy(true);
    try {
      const result = await sendClubChannelMessage(channel.id, body);
      setMessages((current) => {
        const merged = current.some((message) => message.id === result.message.id) ? current : [...current, result.message].slice(-200);
        messagesRef.current = merged;
        return merged;
      });
      setDraft("");
    } catch (cause) { setError(apiErrorMessage(cause, "Mesaj gönderilemedi.")); }
    finally { setBusy(false); }
  };

  const removeMessage = async () => {
    if (!channel || deleteMessageTarget === null) return;
    const messageId = deleteMessageTarget;
    try {
      await deleteClubChannelMessage(channel.id, messageId);
      setMessages((current) => {
        const next = current.filter((message) => message.id !== messageId);
        messagesRef.current = next;
        return next;
      });
    } catch (cause) {
      setError(apiErrorMessage(cause, "Mesaj silinemedi."));
    } finally {
      setDeleteMessageTarget(null);
    }
  };

  const openVoice = async (voiceChannel: NetworkClubChannel) => {
    setError(null);
    try {
      const result = await createRoom(`${club?.name ?? "Kulüp"} · ${voiceChannel.name}`, voiceChannel.kind === "video" ? "video" : "voice", undefined, clubId);
      router.push(`/room/${result.room.id}` as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Ses kanalı açılamadı.")); }
  };

  const createClubRoom = async (kind: "voice" | "video") => {
    if (!club || roomBusy) return;
    setRoomBusy(true);
    setError(null);
    try {
      const label = kind === "video" ? "Görüntülü oda" : "Ses odası";
      const result = await createRoom(`${club.name} · ${label}`, kind, undefined, clubId);
      router.push(`/room/${result.room.id}` as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Kulüp odası açılamadı.")); }
    finally { setRoomBusy(false); }
  };

  const addChannel = async () => {
    if (!newChannelName.trim() || busy) return;
    setBusy(true);
    try { await createClubChannel(clubId, newChannelName.trim(), newChannelKind, newChannelCategory.trim() || "Genel", newChannelAccess); setNewChannelName(""); await load(); }
    catch (cause) { setError(apiErrorMessage(cause, "Kanal oluşturulamadı.")); }
    finally { setBusy(false); }
  };

  const saveClubSettings = async () => {
    if (!clubName.trim() || busy) return;
    setBusy(true);
    try {
      await updateClub(clubId, {
        name: clubName.trim(),
        description: clubDescription.trim(),
        ...(clearClubPassword ? { password: "" } : clubPassword.trim() ? { password: clubPassword.trim() } : {}),
      });
      setClubPassword("");
      setClearClubPassword(false);
      await load();
    } catch (cause) { setError(apiErrorMessage(cause, "Kulüp ayarları kaydedilemedi.")); }
    finally { setBusy(false); }
  };

  const closeClub = async () => {
    setBusy(true);
    try {
      await deleteClub(clubId);
      router.replace("/clubs" as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Kulüp kapatılamadı.")); }
    finally { setBusy(false); setConfirmDelete(false); }
  };

  const deleteChannel = async (channelId: number) => {
    try { await deleteClubChannel(clubId, channelId); await load(); }
    catch (cause) { setError(apiErrorMessage(cause, "Kanal silinemedi.")); }
  };

  const beginChannelEdit = (item: NetworkClubChannel) => {
    setEditChannelId((current) => current === item.id ? null : item.id);
    setEditChannelName(item.name);
    setEditChannelCategory(item.category || "Genel");
    setEditChannelAccess(item.accessRole || "member");
  };

  const saveChannelEdit = async () => {
    if (editChannelId === null || !editChannelName.trim() || !editChannelCategory.trim() || busy) return;
    setBusy(true);
    try {
      await updateClubChannel(clubId, editChannelId, { name: editChannelName.trim(), category: editChannelCategory.trim(), accessRole: editChannelAccess });
      setEditChannelId(null);
      await load();
    } catch (cause) { setError(apiErrorMessage(cause, "Kanal ayarları kaydedilemedi.")); }
    finally { setBusy(false); }
  };

  const moderateMember = async (member: NetworkClubMember) => {
    try {
      await setClubMemberRole(clubId, member.accountId, member.role === "moderator" ? "member" : "moderator");
      await load();
    } catch (cause) { setError(apiErrorMessage(cause, "Üye rolü değiştirilemedi.")); }
  };

  const kickMember = async (member: NetworkClubMember) => {
    try { await removeClubMember(clubId, member.accountId); await load(); }
    catch (cause) { setError(apiErrorMessage(cause, "Üye kulüpten çıkarılamadı.")); }
  };

  const joinPrivateClub = async () => {
    if (!joinPassword || busy) return;
    // Parolalı kulüpte sunucu, üyeliği olmayan herkese kanal/mesaj göstermez
    // (club_password_required). Bu yüzden önce parola ile katılınır, sonra yüklenir.
    setBusy(true);
    setError(null);
    try {
      await joinClub(clubId, joinPassword);
      setJoinPassword("");
      await load();
    } catch (cause) { setError(apiErrorMessage(cause, "Parola doğru değil veya kulübe katılınamadı.")); }
    finally { setBusy(false); }
  };

  const publishPrompt = async () => {
    if (!promptTitle.trim() || !promptBody.trim() || busy) return;
    setBusy(true);
    try {
      await createClubPrompt(clubId, promptTitle.trim(), promptBody.trim());
      setPromptTitle(""); setPromptBody(""); setWeeklyPrompt((await getClubPrompt(clubId)).prompt);
    } catch (cause) { setError(apiErrorMessage(cause, "Haftalık soru açılamadı.")); }
    finally { setBusy(false); }
  };

  const answerPrompt = async () => {
    if (!weeklyPrompt || !promptAnswer.trim() || busy) return;
    setBusy(true);
    try {
      await answerClubPrompt(weeklyPrompt.id, promptAnswer.trim());
      setPromptAnswer(""); setWeeklyPrompt((await getClubPrompt(clubId)).prompt);
    } catch (cause) { setError(apiErrorMessage(cause, "Yanıt kaydedilemedi.")); }
    finally { setBusy(false); }
  };

  const addEvent = async () => {
    if (!eventTitle.trim() || busy) return;
    const startsAt = combineLocalDateAndTime(eventDate, eventTime);
    if (!startsAt) {
      setError("Etkinlik için takvimden tarih ve saat seç.");
      return;
    }
    if (!isValidEventTime(eventDate, eventTime)) {
      setError("Etkinlik tarihi gelecekte ve en fazla 366 gün içinde olmalı.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let mediaId: number | undefined;
      if (eventImageFile) {
        const encoded = await blobToImageMedia(eventImageFile, MAX_POST_IMAGE_BYTES);
        mediaId = (await uploadMedia(encoded.data, encoded.mimeType, "post")).mediaId;
      } else if (eventImageAsset) {
        const encoded = await pickedAssetToBase64(eventImageAsset, MAX_POST_IMAGE_BYTES);
        mediaId = (await uploadMedia(encoded.data, encoded.mimeType, "post")).mediaId;
      }
      await createClubEvent(clubId, { title: eventTitle.trim(), description: eventDescription.trim(), location: eventLocation.trim(), mediaId, startsAt: startsAt.toISOString() });
      setEventTitle(""); setEventDescription(""); setEventLocation("");
      setEventDate(null); setEventTime(null);
      clearEventImage();
      setEvents((await getClubEvents(clubId)).events);
    } catch (cause) { setError(apiErrorMessage(cause, "Etkinlik oluşturulamadı.")); }
    finally { setBusy(false); }
  };

  const answerEvent = async (event: NetworkClubEvent, status: "going" | "interested" | "none") => {
    try {
      await rsvpClubEvent(event.id, status);
      setEvents((await getClubEvents(clubId)).events);
    } catch (cause) { setError(apiErrorMessage(cause, "Etkinlik yanıtı kaydedilemedi.")); }
  };

  const isClubCreator = Boolean(club && user && club.createdBy === user.id);
  const isSiteAdmin = user?.role === "admin" || user?.role === "owner" || club?.role === "admin";
  const canManageSettings = isClubCreator || isSiteAdmin || club?.role === "owner";
  const canManageChannels = canManageSettings || club?.role === "moderator";
  const canManageMembers = canManageChannels;

  const memberRoster = <View style={{ marginVertical: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
    <Text style={{ color: colors.text, fontWeight: "900", fontSize: 16, marginBottom: 8 }}>Üyeler · {members.length}</Text>
    {members.map((member) => <View key={member.accountId} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
      <Text numberOfLines={1} style={{ color: colors.text, flex: 1, fontWeight: "700" }}>{member.displayName}</Text>
      <Text style={{ color: colors.muted, fontSize: 11 }}>{member.role === "owner" ? "Kurucu" : member.role === "moderator" ? "Moderatör" : "Üye"}</Text>
      {canManageMembers && member.role !== "owner" && (canManageSettings || member.role === "member") ? <>
        {canManageSettings ? <Pressable accessibilityRole="button" accessibilityLabel={member.role === "moderator" ? "Moderatörlüğü kaldır" : "Moderatör yap"} onPress={() => void moderateMember(member)} style={{ padding: 8 }}><MaterialIcons name={member.role === "moderator" ? "shield" : "admin-panel-settings"} size={19} color={colors.accent} /></Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Üyeyi kulüpten çıkar" onPress={() => void kickMember(member)} style={{ padding: 8 }}><MaterialIcons name="person-remove" size={19} color={colors.error} /></Pressable>
      </> : null}
    </View>)}
  </View>;

  return (
    <NetworkScreen>
      <View style={{ flex: 1, flexDirection: wideWeb ? "row" : "column" }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 30 }}>
        <NetworkHeader title={club?.name ?? "Kulüp"} subtitle={`${club?.memberCount ?? 0} üye`} onBack={() => safeBack(router)} />
        {club?.description ? <Text style={{ color: colors.muted, marginBottom: 12 }}>{club.description}</Text> : null}
        {!needsPassword ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <NetworkButton label={showRoomPanel ? "Oda panelini kapat" : "Oda oluştur"} icon={showRoomPanel ? "expand-less" : "add-circle-outline"} kind="secondary" onPress={() => setShowRoomPanel((value) => !value)} />
          <NetworkButton label={showEventsPanel ? "Etkinlikleri gizle" : "Etkinlikler"} icon={showEventsPanel ? "expand-less" : "event"} kind="secondary" onPress={() => setShowEventsPanel((value) => !value)} />
          {canManageSettings ? <NetworkButton label={showSettings ? "Ayarları gizle" : "Kulüp ayarları"} icon={showSettings ? "expand-less" : "settings"} kind="secondary" onPress={() => setShowSettings((value) => !value)} /> : null}
        </View> : null}
        {showRoomPanel && !needsPassword ? <View style={{ marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: "900", marginBottom: 8 }}>Kulüp odası oluştur</Text>
          <Text style={{ color: colors.muted, marginBottom: 10 }}>Üyeler bu odaya kulüp kanallarından da katılabilir.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <NetworkButton label="Ses odası aç" icon="volume-up" onPress={() => void createClubRoom("voice")} loading={roomBusy} disabled={roomBusy} />
            <NetworkButton label="Görüntülü oda aç" icon="videocam" kind="secondary" onPress={() => void createClubRoom("video")} loading={roomBusy} disabled={roomBusy} />
          </View>
        </View> : null}
        {canManageSettings && showSettings && !needsPassword ? <View style={{ marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 16, marginBottom: 8 }}>Kulüp ayarları</Text>
          <NetworkField label="Kulüp adı" value={clubName} onChangeText={setClubName} maxLength={60} />
          <NetworkField label="Açıklama" value={clubDescription} onChangeText={setClubDescription} maxLength={500} multiline />
          <NetworkField label="Yeni parola (değiştirmek için doldur)" value={clubPassword} onChangeText={(value) => { setClubPassword(value); setClearClubPassword(false); }} maxLength={256} secureTextEntry />
          <NetworkButton label="Ayarları kaydet" onPress={() => void saveClubSettings()} loading={busy} disabled={!clubName.trim()} />
          {club?.locked ? <Pressable accessibilityRole="button" onPress={() => { setClearClubPassword(true); setClubPassword(""); }} style={{ alignSelf: "flex-start", minHeight: 42, justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ color: colors.accent, fontWeight: "700" }}>Kulüp parolasını kaldır</Text></Pressable> : null}
          <NetworkButton label="Kulübü kapat ve sil" kind="danger" onPress={() => setConfirmDelete(true)} style={{ marginTop: 8 }} />
        </View> : null}
        <NetworkInlineMessage message={error} />
        {needsPassword ? <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "900" }}>🔒 Parolalı kulüp</Text>
          <Text style={{ color: colors.muted, marginTop: 6 }}>Kanalları ve üyeleri görmek için kulüp parolasını gir.</Text>
          <NetworkField label="Kulüp parolası" value={joinPassword} onChangeText={setJoinPassword} maxLength={256} secureTextEntry />
          <NetworkButton label="Parolayla katıl" onPress={() => void joinPrivateClub()} loading={busy} disabled={!joinPassword} />
        </View> : <>
        <NetworkButton label="Kulübün ortak panosu" kind="secondary" onPress={() => router.push(`/boards/club/${clubId}` as never)} style={{ marginBottom: 12 }} />
        {weeklyPrompt ? (
          <View style={{ padding: 14, marginBottom: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12 }}>HAFTANIN SORUSU · {weeklyPrompt.responseCount} yanıt</Text>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 6 }}>{weeklyPrompt.title}</Text>
            <Text style={{ color: colors.muted, marginTop: 4 }}>{weeklyPrompt.prompt}</Text>
            {!weeklyPrompt.ownResponse ? <>
              <TextInput value={promptAnswer} onChangeText={setPromptAnswer} maxLength={1000} multiline placeholder="Sen ne düşünüyorsun?" placeholderTextColor={colors.muted} style={{ minHeight: 72, marginTop: 10, padding: 12, borderRadius: 12, color: colors.text, backgroundColor: colors.background, textAlignVertical: "top" }} />
              <NetworkButton label="Yanıtı paylaş" onPress={() => void answerPrompt()} loading={busy} disabled={!promptAnswer.trim()} style={{ marginTop: 8 }} />
            </> : <Text style={{ color: colors.accent, marginTop: 8 }}>Yanıtın: {weeklyPrompt.ownResponse}</Text>}
            {weeklyPrompt.responses.slice(0, 6).map((response) => <View key={response.id} style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}><Text style={{ color: colors.text, fontWeight: "700" }}>{response.displayName}</Text><Text style={{ color: colors.muted, marginTop: 3 }}>{response.body}</Text></View>)}
          </View>
        ) : club?.role === "owner" || club?.role === "moderator" ? (
          <View style={{ marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.text, fontWeight: "800", marginBottom: 6 }}>Haftanın sorusunu aç</Text>
            <NetworkField label="Başlık" value={promptTitle} onChangeText={setPromptTitle} maxLength={100} />
            <NetworkField label="Soru" value={promptBody} onChangeText={setPromptBody} maxLength={500} multiline />
            <NetworkButton label="7 günlük etkinliği başlat" onPress={() => void publishPrompt()} loading={busy} disabled={!promptTitle.trim() || !promptBody.trim()} />
          </View>
        ) : null}
        {showEventsPanel ? <View style={{ marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900", marginBottom: 8 }}>Kulüp etkinlikleri</Text>
          {!events.length ? <Text style={{ color: colors.muted, marginBottom: 8 }}>Henüz planlanmış etkinlik yok.</Text> : events.map((event) => <View key={event.id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>{event.title}</Text>
            {event.mediaId ? <NetworkImage mediaId={event.mediaId} accessibilityLabel={`${event.title} etkinlik görseli`} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 12, marginTop: 8 }} /> : null}
            <Text style={{ color: colors.muted, marginTop: 3 }}>{new Date(event.startsAt).toLocaleString("tr-TR")}{event.location ? ` · ${event.location}` : ""}</Text>
            {event.description ? <Text style={{ color: colors.muted, marginTop: 4 }}>{event.description}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              <NetworkButton label={event.ownRsvp === "going" ? `Katılıyorsun · ${event.goingCount}` : `Katıl · ${event.goingCount}`} kind={event.ownRsvp === "going" ? "primary" : "secondary"} onPress={() => void answerEvent(event, event.ownRsvp === "going" ? "none" : "going")} />
              <NetworkButton label={event.ownRsvp === "interested" ? `İlgileniyorsun · ${event.interestedCount}` : `İlgileniyorum · ${event.interestedCount}`} kind="quiet" onPress={() => void answerEvent(event, event.ownRsvp === "interested" ? "none" : "interested")} />
              {canManageChannels ? <Pressable accessibilityRole="button" onPress={async () => { try { await deleteClubEvent(event.id); setEvents((await getClubEvents(clubId)).events); } catch (cause) { setError(apiErrorMessage(cause, "Etkinlik silinemedi.")); } }} style={{ minHeight: 42, justifyContent: "center", paddingHorizontal: 10 }}><Text style={{ color: colors.error }}>Sil</Text></Pressable> : null}
            </View>
          </View>)}
          {canManageChannels ? <View style={{ marginTop: 8 }}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: "800", marginBottom: 8 }}>Yeni etkinlik</Text>
            <NetworkField label="Etkinlik adı" value={eventTitle} onChangeText={setEventTitle} maxLength={100} />
            <NetworkDateTimePicker date={eventDate} time={eventTime} onDateChange={setEventDate} onTimeChange={setEventTime} />
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 6 }}>Etkinlik görseli</Text>
              {eventImagePreview ? <Image accessibilityLabel="Seçilen etkinlik görseli" source={{ uri: eventImagePreview }} resizeMode="cover" style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 12, marginBottom: 8 }} /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <NetworkButton label={eventImagePreview ? "Görseli değiştir" : "Görsel ekle"} kind="secondary" onPress={() => void pickEventImage()} loading={eventImageBusy} disabled={busy} />
                {eventImagePreview ? <Pressable accessibilityRole="button" accessibilityLabel="Etkinlik görselini kaldır" onPress={clearEventImage} style={{ minHeight: 42, justifyContent: "center", paddingHorizontal: 10 }}><Text style={{ color: colors.error }}>Kaldır</Text></Pressable> : null}
              </View>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>JPEG, PNG, WebP veya GIF · en fazla 5 MB</Text>
            </View>
            <NetworkField label="Konum (isteğe bağlı)" value={eventLocation} onChangeText={setEventLocation} maxLength={180} />
            <NetworkField label="Açıklama" value={eventDescription} onChangeText={setEventDescription} maxLength={1000} multiline />
            <NetworkButton label="Etkinlik oluştur" onPress={() => void addEvent()} loading={busy} disabled={!eventTitle.trim() || !eventDate || !eventTime} />
          </View> : null}
        </View> : null}
        <Text style={{ color: colors.text, fontWeight: "900", marginVertical: 8 }}>KANALLAR</Text>
        {Array.from(new Set(channels.map((item) => item.category || "Genel"))).map((categoryName) => {
          const items = channels.filter((item) => (item.category || "Genel") === categoryName);
          const collapsed = collapsedCategories.has(categoryName);
          return <View key={categoryName} style={{ marginBottom: 10, padding: 10, borderRadius: 14, backgroundColor: colors.surface }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: !collapsed }} onPress={() => setCollapsedCategories((current) => { const next = new Set(current); if (next.has(categoryName)) next.delete(categoryName); else next.add(categoryName); return next; })} style={{ minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
              <MaterialIcons name={collapsed ? "chevron-right" : "expand-more"} size={21} color={colors.muted} />
              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "900", letterSpacing: 1, flex: 1 }}>{categoryName.toLocaleUpperCase("tr-TR")}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{items.length}</Text>
            </Pressable>
            {!collapsed ? items.map((item) => <View key={item.id} style={{ flexDirection: "row", alignItems: "center", marginVertical: 2 }}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: item.id === channel?.id }} onPress={() => item.kind !== "text" ? void openVoice(item) : setChannel(item)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 12, borderRadius: 11, backgroundColor: item.id === channel?.id ? colors.accentSoft : "transparent" }}>
                <MaterialIcons name={item.kind === "text" ? "tag" : item.kind === "voice" ? "volume-up" : "videocam"} size={20} color={item.id === channel?.id ? colors.accent : colors.muted} />
                <Text style={{ color: item.id === channel?.id ? colors.accent : colors.text, fontWeight: "800", flex: 1 }}>{item.name}</Text>
                {item.accessRole !== "member" ? <MaterialIcons name="lock-outline" size={15} color={colors.muted} /> : null}
                {item.kind !== "text" ? <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "800" }}>Katıl</Text> : null}
              </Pressable>
              {canManageChannels ? <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} kanalını sil`} onPress={() => void deleteChannel(item.id)} style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="delete-outline" size={20} color={colors.error} /></Pressable> : null}
              {canManageChannels ? <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} kanal ayarları`} onPress={() => beginChannelEdit(item)} style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="settings" size={18} color={colors.muted} /></Pressable> : null}
            </View>) : null}
            {!collapsed && items.some((item) => item.id === editChannelId) ? <View style={{ paddingHorizontal: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={{ color: colors.text, fontWeight: "800", marginBottom: 8 }}>Kanal ayarları</Text>
              <NetworkField label="Kanal adı" value={editChannelName} onChangeText={setEditChannelName} maxLength={48} />
              <NetworkField label="Kategori" value={editChannelCategory} onChangeText={setEditChannelCategory} maxLength={48} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                {(["member", "moderator", "owner"] as const).filter((access) => canManageSettings || access !== "owner").map((access) => <Pressable key={access} accessibilityRole="button" accessibilityState={{ selected: editChannelAccess === access }} onPress={() => setEditChannelAccess(access)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: editChannelAccess === access ? colors.accentSoft : colors.surface }}><Text style={{ color: colors.text }}>{access === "member" ? "Tüm üyeler" : access === "moderator" ? "Moderatör ve kurucu" : "Yalnızca kurucu"}</Text></Pressable>)}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}><NetworkButton label="Kaydet" onPress={() => void saveChannelEdit()} loading={busy} disabled={!editChannelName.trim() || !editChannelCategory.trim()} /><NetworkButton label="Vazgeç" kind="quiet" onPress={() => setEditChannelId(null)} /></View>
            </View> : null}
          </View>;
        })}
        {canManageChannels ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={{ color: colors.text, fontWeight: "800", marginBottom: 8 }}>Kanal ekle</Text>
            <NetworkField label="Kanal adı" value={newChannelName} onChangeText={setNewChannelName} maxLength={48} />
            <NetworkField label="Kategori" value={newChannelCategory} onChangeText={setNewChannelCategory} maxLength={48} placeholder="Genel" />
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
              {(["text", "voice", "video"] as const).map((kind) => (
                <Pressable key={kind} onPress={() => setNewChannelKind(kind)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: newChannelKind === kind ? colors.accentSoft : colors.surface }}>
                  <Text style={{ color: colors.text }}>{kind === "text" ? "Yazı" : kind === "voice" ? "Ses" : "Görüntülü"}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 6 }}>Kanal erişimi</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              {(["member", "moderator", "owner"] as const).map((access) => <Pressable key={access} accessibilityRole="button" accessibilityState={{ selected: newChannelAccess === access }} onPress={() => setNewChannelAccess(access)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: newChannelAccess === access ? colors.accentSoft : colors.surface }}><Text style={{ color: colors.text }}>{access === "member" ? "Tüm üyeler" : access === "moderator" ? "Moderatör ve kurucu" : "Yalnızca kurucu"}</Text></Pressable>)}
            </View>
            <NetworkButton label="Kanal oluştur" onPress={() => void addChannel()} loading={busy} disabled={!newChannelName.trim()} />
          </View>
        ) : null}
        {!wideWeb ? memberRoster : null}
        <Text style={{ color: colors.text, fontWeight: "800", marginBottom: 8 }}>#{channel?.name ?? "kanal seç"}</Text>
        {channel?.kind === "text" ? (
          <>
            <View style={{ minHeight: 260, gap: 8, paddingVertical: 8 }}>
              {messages.map((message) => (
                <View key={message.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, alignSelf: "stretch", borderRadius: 12, padding: 10, backgroundColor: colors.surface }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12 }}>{message.senderName}</Text>
                    <Text style={{ color: colors.text, marginTop: 3 }}>{message.body}</Text>
                  </View>
                  {message.senderId === user?.id || canManageChannels ? <Pressable accessibilityRole="button" accessibilityLabel="Kanal mesajını sil" onPress={() => setDeleteMessageTarget(message.id)} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="delete-outline" size={19} color={colors.muted} /></Pressable> : null}
                </View>
              ))}
              {!messages.length ? <Text style={{ color: colors.muted }}>Bu kanalda henüz mesaj yok.</Text> : null}
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send()} maxLength={2000} placeholder="Kanala mesaj yaz…" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 46, paddingHorizontal: 14, borderRadius: 23, backgroundColor: colors.surface, color: colors.text }} />
              <Pressable accessibilityRole="button" disabled={busy || !draft.trim()} onPress={() => void send()} style={{ minWidth: 46, minHeight: 46, alignItems: "center", justifyContent: "center" }}><MaterialIcons name="send" size={21} color={colors.accent} /></Pressable>
            </View>
          </>
        ) : channel ? <Text style={{ color: colors.muted }}>Odaya katılmak için kanalın Katıl düğmesine dokun.</Text> : null}
        <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: "900" }}>Kulüp oyun odaları</Text>
          <Text style={{ color: colors.muted, marginTop: 4 }}>Kulüp üyeleriyle canlı Tabu oynayın; Yılan 3D ve Network Sprint'i tek başınıza oynayıp global puan toplayın.</Text>
          <NetworkButton label="Yılan 3D oyna" icon="sports-esports" kind="secondary" onPress={() => router.push("/games/yilan" as never)} style={{ marginTop: 8 }} />
          <NetworkButton label="Kulüpte Tabu oyna" icon="quiz" kind="secondary" onPress={() => router.push({ pathname: "/games/tabu", params: { clubId: String(clubId) } } as never)} style={{ marginTop: 8 }} />
        </View>
        </>}
      </ScrollView>
      {wideWeb ? <View style={{ width: 280, padding: 12, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.background }}>{memberRoster}</View> : null}
      </View>
      <NetworkConfirm visible={confirmDelete} title="Kulüp silinsin mi?" body="Kulüp, kanalları ve mesajları kalıcı olarak silinecek. Bu işlem geri alınamaz." confirmLabel="Kulübü sil" danger onCancel={() => setConfirmDelete(false)} onConfirm={() => void closeClub()} />
      <NetworkConfirm visible={deleteMessageTarget !== null} title="Kanal mesajı silinsin mi?" body="Kendi mesajını silebilirsin. Bu işlem geri alınamaz." confirmLabel="Mesajı sil" danger onCancel={() => setDeleteMessageTarget(null)} onConfirm={() => void removeMessage()} />
    </NetworkScreen>
  );
}
