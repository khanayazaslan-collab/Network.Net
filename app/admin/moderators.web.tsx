import { useCallback, useEffect, useState } from "react";
import { Redirect, useRouter } from "expo-router";
import { Text, View, ActivityIndicator } from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { StaffAccount, StaffPermission } from "@shared/site-design";
import {
  NetworkButton,
  NetworkCard,
  NetworkConfirm,
  NetworkField,
  NetworkHeader,
  NetworkImage,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { PermissionFields } from "@/components/moderation/PermissionFields";
import {
  apiErrorMessage,
  pickedAssetToBase64,
  uploadMedia,
} from "@/lib/network-api";
import {
  createModerator,
  listModerators,
  updateModerator,
} from "@/lib/network-staff";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { safeBack } from "@/lib/safe-back";

export default function ModeratorManagement() {
  const router = useRouter();
  const { user, authState } = useNetworkAuth();
  const { colors } = useNetworkTheme();
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<StaffAccount | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [permissions, setPermissions] = useState<StaffPermission[]>([]);
  const [badge, setBadge] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<StaffAccount | null>(null);
  const owner = user?.role === "owner";
  const load = useCallback(async () => {
    if (!owner) return;
    setLoading(true);
    try {
      setAccounts((await listModerators()).moderators);
    } catch (e) {
      setError(apiErrorMessage(e, "Moderatörler alınamadı."));
    } finally {
      setLoading(false);
    }
  }, [owner]);
  useEffect(() => {
    void load();
  }, [load]);
  const clearForm = () => {
    setEditing(null);
    setUsername("");
    setDisplayName("");
    setPassword("");
    setPermissions([]);
    setBadge(null);
    setFormOpen(false);
  };
  const open = (account?: StaffAccount) => {
    clearForm();
    setError(null);
    setNotice(null);
    setFormOpen(true);
    if (account) {
      setEditing(account);
      setUsername(account.username);
      setDisplayName(account.displayName);
      setPermissions(account.permissions);
      setBadge(account.badgeMediaId);
    }
  };
  const pickBadge = async () => {
    setError(null);
    setUploading(true);
    try {
      const choice = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        base64: true,
        quality: 0.9,
      });
      if (choice.canceled || !choice.assets[0]) return;
      const encoded = await pickedAssetToBase64(choice.assets[0]);
      const result = await uploadMedia(encoded.data, encoded.mimeType, "badge");
      setBadge(result.mediaId);
    } catch (e) {
      setError(
        apiErrorMessage(e, "Rozet yüklenemedi. JPEG, PNG veya WebP kullanın."),
      );
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    setError(null);
    setNotice(null);
    if (!displayName.trim()) return setError("Görünen ad gerekli.");
    if (!editing && !/^[A-Za-z0-9_]{3,32}$/.test(username.trim()))
      return setError("Kullanıcı adı 3–32 harf/rakam veya alt çizgi içermeli.");
    if (!editing && (password.length < 12 || password.length > 256))
      return setError("İlk parola 12–256 karakter olmalı.");
    setBusy(true);
    try {
      if (editing)
        await updateModerator(editing.id, {
          displayName: displayName.trim(),
          permissions,
          badgeMediaId: badge,
        });
      else
        await createModerator({
          username: username.trim(),
          displayName: displayName.trim(),
          password,
          permissions,
          badgeMediaId: badge,
        });
      setPassword("");
      setNotice(
        editing
          ? "Moderatör izinleri ve rozeti güncellendi."
          : "Moderatör hesabı oluşturuldu. İlk parolayı yalnızca ilgili kişiye güvenli yoldan iletin.",
      );
      clearForm();
      await load();
    } catch (e) {
      setError(
        apiErrorMessage(
          e,
          "Hesap kaydedilemedi. Kullanıcı adı daha önce alınmış olabilir.",
        ),
      );
    } finally {
      setBusy(false);
      setPassword("");
    }
  };
  const disable = async () => {
    const account = disabling;
    setDisabling(null);
    if (!account) return;
    setBusy(true);
    setError(null);
    try {
      await updateModerator(account.id, { disabled: !account.disabled });
      setNotice(
        account.disabled
          ? "Hesap etkinleştirildi."
          : "Hesap devre dışı bırakıldı; eski oturumları kapatıldı.",
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e, "Hesap durumu değiştirilemedi."));
    } finally {
      setBusy(false);
    }
  };
  if (authState === "loading")
    return (
      <NetworkScreen>
        <ActivityIndicator color={colors.accent} />
      </NetworkScreen>
    );
  if (!user) return <Redirect href="/auth/login" />;
  if (!owner)
    return (
      <NetworkScreen>
        <NetworkHeader
          title="Moderatör yönetimi"
          onBack={() => safeBack(router)}
        />
        <NetworkInlineMessage message="Bu alan yalnızca uygulama sahibi Docka’ya açıktır." />
      </NetworkScreen>
    );
  return (
    <NetworkScreen scroll contentStyle={{ maxWidth: 1000 }}>
      <NetworkHeader
        title="Ekip ve izinler"
        subtitle="Davetli ağın yönetimini kontrollü paylaş"
        onBack={() => safeBack(router)}
        right={
          <NetworkButton
            label="Moderatör ekle"
            icon="person-add"
            onPress={() => open()}
            disabled={busy}
          />
        }
      />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={notice} kind="success" />
      <NetworkCard>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 20 }}>
          Yetkiyi sen belirle.
        </Text>
        <Text style={{ color: colors.muted, lineHeight: 22, marginTop: 8 }}>
          Her görevliye yalnızca ihtiyacı olan izinleri ver. Moderator hesabı
          kullanıcı adıyla girer; sıradan kullanıcı kayıtları hâlâ davet ve
          e-posta doğrulaması gerektirir. Özel rozet görevli kimliğini belirtir,
          kurucu statüsü veya premium tanımlamaz.
        </Text>
      </NetworkCard>
      {formOpen ? (
        <NetworkCard>
          <Text
            style={{
              color: colors.text,
              fontSize: 22,
              fontWeight: "700",
              marginBottom: 16,
            }}
          >
            {editing ? "Moderatörü düzenle" : "Yeni moderatör"}
          </Text>
          <NetworkField
            label="Kullanıcı adı"
            value={username}
            onChangeText={setUsername}
            editable={!editing}
            maxLength={32}
            placeholder="ornek_moderator"
          />
          <NetworkField
            label="Görünen ad"
            value={displayName}
            onChangeText={setDisplayName}
            maxLength={120}
          />
          {!editing ? (
            <>
              <NetworkField
                label="İlk parola"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                maxLength={256}
                autoComplete="new-password"
                placeholder="12–256 karakter"
              />
              <Text
                style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}
              >
                Parola yalnızca bu form gönderilirken kullanılır; sunucu
                hash’ler. Görevli kendi ayarlarından değiştirebilir.
              </Text>
            </>
          ) : null}
          <PermissionFields value={permissions} onChange={setPermissions} />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginVertical: 12,
            }}
          >
            {badge ? (
              <NetworkImage
                mediaId={badge}
                accessibilityLabel="Moderatör rozet önizlemesi"
                style={{ width: 36, height: 36, borderRadius: 8 }}
              />
            ) : null}
            <NetworkButton
              label={
                badge ? "Rozet ikonunu değiştir" : "Özel rozet ikonu yükle"
              }
              onPress={pickBadge}
              loading={uploading}
              kind="secondary"
              icon="upload"
            />
            {badge ? (
              <NetworkButton
                label="Rozeti kaldır"
                onPress={() => setBadge(null)}
                kind="quiet"
              />
            ) : null}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>
            PNG / JPEG / WebP, en fazla 5 MB. Tercihen kare, şeffaf PNG. SVG ve
            çalıştırılabilir dosya kabul edilmez.
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <NetworkButton
              label={editing ? "Değişiklikleri kaydet" : "Hesabı oluştur"}
              onPress={save}
              loading={busy}
              disabled={uploading}
            />
            <NetworkButton
              label="Vazgeç"
              kind="quiet"
              onPress={clearForm}
              disabled={busy}
            />
          </View>
        </NetworkCard>
      ) : null}
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : accounts.length === 0 ? (
        <NetworkCard>
          <Text style={{ color: colors.muted }}>
            Henüz moderator hesabı yok. “Moderatör ekle” ile oluşturabilirsiniz.
          </Text>
        </NetworkCard>
      ) : (
        accounts.map((account) => (
          <NetworkCard key={account.id}>
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              {account.badgeMediaId ? (
                <NetworkImage
                  mediaId={account.badgeMediaId}
                  accessibilityLabel={`${account.displayName} görevli rozeti`}
                  style={{ width: 26, height: 26 }}
                />
              ) : null}
              <Text
                style={{ color: colors.text, fontSize: 18, fontWeight: "700" }}
              >
                {account.displayName}
              </Text>
              <Text style={{ color: colors.muted }}>
                @{account.username} ·{" "}
                {account.disabled ? "Devre dışı" : "Etkin"}
              </Text>
            </View>
            <Text
              style={{
                color: colors.muted,
                fontSize: 13,
                lineHeight: 20,
                marginVertical: 10,
              }}
            >
              {account.permissions.length
                ? account.permissions
                    .map(
                      (p) =>
                        ({
                          "design.edit": "Tasarım",
                          "design.publish": "Yayın",
                          "content.moderate": "İçerik",
                          "accounts.moderate": "Hesaplar",
                          "invites.manage": "Davetler",
                        })[p],
                    )
                    .join(" · ")
                : "Henüz yönetim izni verilmedi."}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <NetworkButton
                label="İzinler ve rozet"
                kind="secondary"
                onPress={() => open(account)}
                disabled={busy}
              />
              <NetworkButton
                label={account.disabled ? "Etkinleştir" : "Devre dışı bırak"}
                kind={account.disabled ? "quiet" : "danger"}
                onPress={() => setDisabling(account)}
                disabled={busy}
              />
            </View>
          </NetworkCard>
        ))
      )}
      <NetworkConfirm
        visible={Boolean(disabling)}
        title={
          disabling?.disabled ? "Hesabı etkinleştir" : "Hesabı devre dışı bırak"
        }
        body={
          disabling?.disabled
            ? "Bu görevli tekrar oturum açabilecek."
            : "Bu görevlinin oturumları kapatılacak. İçerikleri silinmeyecek."
        }
        danger={!disabling?.disabled}
        onCancel={() => setDisabling(null)}
        onConfirm={disable}
      />
    </NetworkScreen>
  );
}
