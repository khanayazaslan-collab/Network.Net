import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NetworkPost } from "@shared/network";
import { PostCard } from "@/components/network/PostCard";
import { NetworkButton, NetworkEmpty, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { NetworkDateTimePicker } from "@/components/network/NetworkDateTimePicker";
import { apiErrorMessage, createSharedFeedActivity, getSharedFeedActivities, getSharedFeedPosts, listSharedFeeds, respondSharedFeedActivity, toggleLike } from "@/lib/network-api";
import type { NetworkSharedFeed } from "@shared/network";
import type { NetworkSharedFeedActivity } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";
import { combineLocalDateAndTime, isValidEventTime } from "@/lib/event-date-time";

export default function SharedFeedDetailScreen() {
  const router = useRouter();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const feedId = Number(rawId);
  const { colors } = useNetworkTheme();
  const [feed, setFeed] = useState<NetworkSharedFeed | null>(null);
  const [posts, setPosts] = useState<NetworkPost[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activities, setActivities] = useState<NetworkSharedFeedActivity[]>([]);
  const [activityKind, setActivityKind] = useState<"poll" | "event">("poll");
  const [activityTitle, setActivityTitle] = useState("");
  const [activityDetails, setActivityDetails] = useState("");
  const [activityOptions, setActivityOptions] = useState("");
  const [activityDate, setActivityDate] = useState<Date | null>(null);
  const [activityTime, setActivityTime] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!Number.isSafeInteger(feedId) || feedId <= 0) { setError("Ortak akış adresi geçersiz."); return; }
    setError(null);
    try {
      const [list, page, activityResult] = await Promise.all([listSharedFeeds(), getSharedFeedPosts(feedId), getSharedFeedActivities(feedId)]);
      setFeed(list.feeds.find((item) => item.id === feedId) ?? null);
      setPosts(page.posts);
      setCursor(page.nextCursor);
      setActivities(activityResult.activities);
    } catch (cause) { setError(apiErrorMessage(cause, "Ortak akış yüklenemedi.")); }
  }, [feedId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const more = async () => {
    if (!cursor || busy) return;
    setBusy(true);
    try {
      const page = await getSharedFeedPosts(feedId, cursor);
      setPosts((current) => [...current, ...page.posts.filter((post) => !current.some((item) => item.id === post.id))]);
      setCursor(page.nextCursor);
    } catch (cause) { setError(apiErrorMessage(cause, "Daha fazla gönderi yüklenemedi.")); }
    finally { setBusy(false); }
  };
  const like = async (post: NetworkPost) => {
    try {
      const result = await toggleLike(post.id);
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, liked: result.liked, likeCount: result.likeCount } : item));
      return true;
    } catch (cause) { setError(apiErrorMessage(cause, "Beğeni güncellenemedi.")); return false; }
  };
  const submitActivity = async () => {
    if (!activityTitle.trim() || busy) return;
    const startsAt = combineLocalDateAndTime(activityDate, activityTime);
    if (activityKind === "event" && !startsAt) {
      setError("Buluşma için takvimden tarih ve saat seç.");
      return;
    }
    if (activityKind === "event" && !isValidEventTime(activityDate, activityTime)) {
      setError("Buluşma tarihi gelecekte ve en fazla 366 gün içinde olmalı.");
      return;
    }
    setBusy(true); setError(null);
    try {
      if (activityKind === "poll") {
        const options = activityOptions.split(/\n|,/).map((item) => item.trim()).filter(Boolean);
        await createSharedFeedActivity(feedId, { kind: "poll", title: activityTitle.trim(), details: activityDetails.trim(), options });
      } else if (startsAt) {
        await createSharedFeedActivity(feedId, { kind: "event", title: activityTitle.trim(), details: activityDetails.trim(), startsAt: startsAt.toISOString() });
      } else {
        setError("Buluşma için takvimden tarih ve saat seç.");
        return;
      }
      setActivityTitle(""); setActivityDetails(""); setActivityOptions("");
      setActivityDate(null); setActivityTime(null);
      setActivities((await getSharedFeedActivities(feedId)).activities);
    } catch (cause) { setError(apiErrorMessage(cause, "Ortak etkinlik oluşturulamadı.")); }
    finally { setBusy(false); }
  };
  const respond = async (activity: NetworkSharedFeedActivity, response: string) => {
    try { await respondSharedFeedActivity(activity.id, activity.ownResponse === response ? "none" : response); setActivities((await getSharedFeedActivities(feedId)).activities); }
    catch (cause) { setError(apiErrorMessage(cause, "Yanıt kaydedilemedi.")); }
  };
  return (
    <NetworkScreen>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
        <NetworkHeader title={feed?.name ?? "Ortak akış"} subtitle={feed?.description || "Birlikte seçtiğiniz konulardan açık gönderiler"} onBack={() => safeBack(router)} right={<Pressable accessibilityRole="button" onPress={() => router.push("/shared-feeds" as never)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.accent, fontWeight: "800" }}>Akışları yönet</Text></Pressable>} />
        <NetworkInlineMessage message={error} />
        <View style={{ marginBottom: 16, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "900", marginBottom: 8 }}>Ortak kararlar</Text>
          {activities.map((activity) => <View key={activity.id} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 10 }}>
            <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12 }}>{activity.kind === "poll" ? "ANKET" : "BULUŞMA"}</Text>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 3 }}>{activity.title}</Text>
            {activity.kind === "event" && activity.startsAt ? <Text style={{ color: colors.muted, marginTop: 3 }}>{new Date(activity.startsAt).toLocaleString("tr-TR")}</Text> : null}
            {activity.details ? <Text style={{ color: colors.muted, marginTop: 3 }}>{activity.details}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 }}>
              {(activity.kind === "poll" ? activity.options : ["going", "interested"]).map((option) => <Pressable key={option} accessibilityRole="button" onPress={() => void respond(activity, option)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: activity.ownResponse === option ? colors.accentSoft : colors.background }}><Text style={{ color: activity.ownResponse === option ? colors.accent : colors.text, fontWeight: "700" }}>{activity.kind === "event" ? option === "going" ? "Katılıyorum" : "İlgileniyorum" : option} · {activity.counts[option] ?? 0}</Text></Pressable>)}
              {activity.ownResponse ? <Pressable onPress={() => void respond(activity, activity.ownResponse!)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ color: colors.muted }}>Yanıtı kaldır</Text></Pressable> : null}
            </View>
          </View>)}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
            {(["poll", "event"] as const).map((kind) => <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ selected: activityKind === kind }} onPress={() => setActivityKind(kind)} style={{ minHeight: 38, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: activityKind === kind ? colors.accentSoft : colors.background }}><Text style={{ color: activityKind === kind ? colors.accent : colors.text }}>{kind === "poll" ? "Anket" : "Buluşma"}</Text></Pressable>)}
          </View>
          <TextInput value={activityTitle} onChangeText={setActivityTitle} maxLength={120} placeholder={activityKind === "poll" ? "Anket sorusu" : "Buluşma başlığı"} placeholderTextColor={colors.muted} style={{ minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.background, color: colors.text }} />
          <TextInput value={activityDetails} onChangeText={setActivityDetails} maxLength={1000} placeholder="Açıklama" placeholderTextColor={colors.muted} style={{ minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.background, color: colors.text }} />
          {activityKind === "poll" ? <TextInput value={activityOptions} onChangeText={setActivityOptions} maxLength={600} placeholder="Seçenekleri virgül veya satırla ayır" placeholderTextColor={colors.muted} style={{ minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.background, color: colors.text }} /> : <NetworkDateTimePicker date={activityDate} time={activityTime} onDateChange={setActivityDate} onTimeChange={setActivityTime} />}
          <NetworkButton label={activityKind === "poll" ? "Anket oluştur" : "Buluşma planla"} onPress={() => void submitActivity()} loading={busy} disabled={!activityTitle.trim() || (activityKind === "poll" && activityOptions.split(/\n|,/).filter((item) => item.trim()).length < 2) || (activityKind === "event" && (!activityDate || !activityTime))} style={{ marginTop: 8 }} />
        </View>
        {!posts.length && !error ? <NetworkEmpty title="Bu konularda henüz gönderi yok" body="Üyelerin bu konularda herkese açık gönderileri paylaştıkça burada görünür." /> : posts.map((post) => <PostCard key={post.id} post={post} onLike={() => like(post)} onAuthorPress={() => router.push(`/profile/${post.author.id}` as never)} />)}
        {cursor ? <NetworkButton label="Daha eski gönderileri yükle" kind="secondary" onPress={() => void more()} loading={busy} style={{ marginTop: 12 }} /> : null}
      </ScrollView>
    </NetworkScreen>
  );
}
