import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { NETWORK_CATEGORIES } from "@shared/network";
import { NetworkButton, NetworkCard, NetworkConfirm, NetworkEmpty, NetworkField, NetworkHeader, NetworkInlineMessage, NetworkScreen } from "@/components/network/NetworkUI";
import { acceptSharedFeed, apiErrorMessage, createSharedFeed, deleteSharedFeed, discover, listSharedFeedInvitations, listSharedFeeds } from "@/lib/network-api";
import type { NetworkSharedFeed, NetworkUser } from "@shared/network";
import { useNetworkTheme } from "@/lib/network-theme";
import { useNetworkAuth } from "@/lib/network-auth";
import { safeBack } from "@/lib/safe-back";

export default function SharedFeedsScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [feeds, setFeeds] = useState<NetworkSharedFeed[]>([]);
  const [invitations, setInvitations] = useState<Array<{ id: number; name: string; description: string; ownerId: number }>>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NetworkUser[]>([]);
  const [inviteIds, setInviteIds] = useState<number[]>([]);
  const [categories, setCategories] = useState<string[]>(["general"]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const remove = async () => {
    if (deleteTarget === null) return;
    setBusy(true);
    try { await deleteSharedFeed(deleteTarget); setFeeds((current) => current.filter((feed) => feed.id !== deleteTarget)); setError(null); }
    catch (cause) { setError(apiErrorMessage(cause, "Ortak akış kapatılamadı.")); }
    finally { setDeleteTarget(null); setBusy(false); }
  };
  const load = useCallback(async () => {
    try {
      const [feedResult, invitationResult] = await Promise.all([listSharedFeeds(), listSharedFeedInvitations()]);
      setFeeds(feedResult.feeds);
      setInvitations(invitationResult.invitations);
    } catch (cause) { setError(apiErrorMessage(cause, "Ortak akışlar yüklenemedi.")); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const search = async () => {
    if (query.trim().length < 2) { setResults([]); return; }
    try { setResults((await discover(query.trim())).users.slice(0, 8)); }
    catch (cause) { setError(apiErrorMessage(cause, "Üye araması yapılamadı.")); }
  };
  const create = async () => {
    if (busy || name.trim().length < 2 || categories.length === 0) return;
    setBusy(true); setError(null);
    try {
      const { feedId } = await createSharedFeed({ name: name.trim(), description: description.trim(), categorySlugs: categories, inviteAccountIds: inviteIds });
      await load();
      router.push(`/shared-feeds/${feedId}` as never);
    } catch (cause) { setError(apiErrorMessage(cause, "Ortak akış oluşturulamadı.")); }
    finally { setBusy(false); }
  };
  const accept = async (feedId: number) => {
    try { await acceptSharedFeed(feedId); await load(); }
    catch (cause) { setError(apiErrorMessage(cause, "Davet kabul edilemedi.")); }
  };
  return (
    <NetworkScreen>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
        <NetworkHeader title="Kesişim akışları" subtitle="Arkadaşlarınla ortak konuları keşfet" onBack={() => safeBack(router)} />
        <NetworkInlineMessage message={error} />
        {invitations.length ? <>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 14 }}>Davetler</Text>
          {invitations.map((invite) => <NetworkCard key={invite.id} style={{ marginTop: 8 }}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>{invite.name}</Text>
            {invite.description ? <Text style={{ color: colors.muted, marginTop: 4 }}>{invite.description}</Text> : null}
            <NetworkButton label="Akışa katıl" onPress={() => void accept(invite.id)} style={{ marginTop: 10 }} />
          </NetworkCard>)}
        </> : null}
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 18 }}>Akışlarım</Text>
        {feeds.filter((feed) => feed.status === "active").length === 0 ? <NetworkEmpty title="Henüz ortak akış yok" body="Bir konu seçip arkadaşlarını davet ederek başlayabilirsin." /> : feeds.filter((feed) => feed.status === "active").map((feed) => <NetworkCard key={feed.id} style={{ marginTop: 8 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Pressable onPress={() => router.push(`/shared-feeds/${feed.id}` as never)} style={{ flex: 1, minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.text, fontWeight: "800" }}>{feed.name}</Text>{feed.description ? <Text style={{ color: colors.muted, marginTop: 4 }}>{feed.description}</Text> : null}</Pressable>{feed.ownerId === user?.id ? <NetworkButton label="Kapat" kind="danger" onPress={() => setDeleteTarget(feed.id)} /> : null}</View></NetworkCard>)}
        <NetworkCard style={{ marginTop: 18 }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginBottom: 8 }}>Yeni ortak akış</Text>
          <NetworkField label="Akış adı" value={name} onChangeText={setName} maxLength={60} placeholder="Örn. Hafta sonu fikirleri" />
          <NetworkField label="Kısa açıklama" value={description} onChangeText={setDescription} maxLength={240} placeholder="Birlikte ne keşfedeceğiz?" />
          <Text style={{ color: colors.muted, marginTop: 6, marginBottom: 8 }}>Ortak konular</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {NETWORK_CATEGORIES.map((category) => {
              const active = categories.includes(category.slug);
              return <Pressable key={category.slug} accessibilityRole="checkbox" accessibilityState={{ checked: active }} onPress={() => setCategories((old) => active ? old.filter((item) => item !== category.slug) : [...old, category.slug])} style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: "center", borderRadius: 19, backgroundColor: active ? colors.accentSoft : colors.surface }}><Text style={{ color: active ? colors.accent : colors.text }}>{category.label}</Text></Pressable>;
            })}
          </View>
          <Text style={{ color: colors.muted, marginTop: 14 }}>Davet et · kişilerin özel izleme geçmişi paylaşılmaz</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} placeholder="Üye adı ara" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface, color: colors.text }} />
            <NetworkButton label="Ara" kind="secondary" onPress={() => void search()} />
          </View>
          {results.map((member) => {
            const selected = inviteIds.includes(member.id);
            return <Pressable key={member.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => setInviteIds((old) => selected ? old.filter((id) => id !== member.id) : old.length < 8 ? [...old, member.id] : old)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border }}><Text style={{ color: colors.text }}>{member.displayName}</Text><Text style={{ color: colors.accent, fontWeight: "800" }}>{selected ? "Davet edilecek ✓" : "Seç"}</Text></Pressable>;
          })}
          <NetworkButton label="Ortak akışı oluştur" onPress={() => void create()} loading={busy} disabled={name.trim().length < 2 || categories.length === 0} style={{ marginTop: 14 }} />
        </NetworkCard>
      </ScrollView>
      <NetworkConfirm visible={deleteTarget !== null} title="Ortak akış kapatılsın mı?" body="Akış ve davetleri kalıcı olarak kaldırılır." confirmLabel="Kapat" danger onCancel={() => setDeleteTarget(null)} onConfirm={() => void remove()} />
    </NetworkScreen>
  );
}
