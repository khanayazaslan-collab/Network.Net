import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { createElement } from "react";
import { useRouter } from "expo-router";
import type { Visibility } from "@shared/network";
import { NETWORK_CATEGORIES, type NetworkCategorySlug } from "@shared/network";
import {
  NetworkButton,
  NetworkCard,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import {
  apiErrorMessage,
  createPost,
  pickedAssetToBase64,
  uploadMedia,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { blobToPostMedia } from "@/lib/network-media-helpers";
import { pickFileWeb } from "@/lib/web-file";
const visibilityOptions: Array<{
  value: Visibility;
  label: string;
  detail: string;
}> = [
  {
    value: "public",
    label: "Üyelere açık",
    detail: "Davetli üyeler görebilir.",
  },
  {
    value: "followers",
    label: "Takipçiler",
    detail: "Yalnızca takipçilerin görebilir.",
  },
  {
    value: "private",
    label: "Yalnızca ben",
    detail: "Profilinde sadece sen görürsün.",
  },
];
export default function ComposeScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [categories, setCategories] = useState<NetworkCategorySlug[]>(["general"]);
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [webFile, setWebFile] = useState<File | null>(null);
  const [webPreview, setWebPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const clearMedia = () => {
    setAsset(null);
    setWebFile(null);
    if (webPreview) URL.revokeObjectURL(webPreview);
    setWebPreview(null);
  };
  const pick = async () => {
    setError(null);
    if (Platform.OS === "web") {
      const file = await pickFileWeb(
        "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm",
      );
      if (!file) return;
      if (webPreview) URL.revokeObjectURL(webPreview);
      setWebFile(file);
      setWebPreview(URL.createObjectURL(file));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 1,
      selectionLimit: 1,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) setAsset(result.assets[0]);
  };
  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!body.trim() && !asset && !webFile)
      return setError("Bir metin, görsel veya video ekle.");
    if (body.length > 2000) return setError("Gönderi 2000 karakteri aşamaz.");
    setLoading(true);
    try {
      let mediaId: number | undefined;
      if (webFile) {
        const encoded = await blobToPostMedia(webFile);
        mediaId = (await uploadMedia(encoded.data, encoded.mimeType, "post"))
          .mediaId;
      } else if (asset) {
        const encoded = await pickedAssetToBase64(asset);
        mediaId = (await uploadMedia(encoded.data, encoded.mimeType, "post"))
          .mediaId;
      }
      await createPost(body.trim(), visibility, mediaId, categories);
      setBody("");
      clearMedia();
      setNotice("Gönderin paylaşıldı.");
      setTimeout(() => router.replace("/(tabs)"), 450);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Gönderi paylaşılamadı."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Paylaş" subtitle="Davetli akışa bir not bırak" />
      <NetworkInlineMessage message={error} />
      <NetworkInlineMessage message={notice} kind="success" />
      <NetworkField
        label="Ne düşünüyorsun?"
        value={body}
        onChangeText={setBody}
        placeholder="Sakin, gerçek bir not..."
        multiline
        maxLength={2000}
      />
      <NetworkButton
        label={
          asset || webFile
            ? "Başka dosya seç"
            : Platform.OS === "web"
              ? "Görsel veya video ekle"
              : "Görsel ekle"
        }
        kind="secondary"
        icon="image"
        onPress={pick}
      />
      <Text
        style={{
          color: colors.muted,
          fontSize: 13,
          marginTop: 7,
          marginBottom: 14,
        }}
      >
        {Platform.OS === "web"
          ? "Görsel: JPEG, PNG, WebP, GIF (hareketli olarak paylaşılır) · en fazla 5 MB — Video: MP4, WebM · en fazla 25 MB. Videolardaki gömülü bilgiler (ör. konum) temizlenmez."
          : "JPEG, PNG veya WebP · en fazla 5 MB"}
      </Text>
      {asset || webFile ? (
        <NetworkCard style={{ padding: 8 }}>
          {webFile && webPreview ? (
            webFile.type.startsWith("video/") ? (
              <View
                style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 8 }}
              >
                {createElement("video", {
                  src: webPreview,
                  controls: true,
                  playsInline: true,
                  style: {
                    width: "100%",
                    height: "100%",
                    borderRadius: 8,
                    background: "#000",
                    objectFit: "contain",
                  },
                })}
              </View>
            ) : (
              <Image
                source={{ uri: webPreview }}
                style={{ width: "100%", aspectRatio: 1.4, borderRadius: 8 }}
                resizeMode="cover"
              />
            )
          ) : asset ? (
            <Image
              source={{ uri: asset.uri }}
              style={{ width: "100%", aspectRatio: 1.4, borderRadius: 8 }}
              resizeMode="cover"
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={clearMedia}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text
              style={{
                color: colors.error,
                fontWeight: "700",
                textAlign: "center",
              }}
            >
              Dosyayı kaldır
            </Text>
          </Pressable>
        </NetworkCard>
      ) : null}
      <Text
        style={{
          color: colors.text,
          fontWeight: "800",
          marginTop: 8,
          marginBottom: 8,
        }}
      >
        Görünürlük
      </Text>
      <Text
        style={{
          color: colors.text,
          fontWeight: "800",
          marginTop: 8,
          marginBottom: 8,
        }}
      >
        Kategoriler (en fazla 3)
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {NETWORK_CATEGORIES.map((category) => {
          const selected = categories.includes(category.slug);
          return (
            <Pressable
              key={category.slug}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                setCategories((current) => {
                  if (current.includes(category.slug)) {
                    return current.length > 1
                      ? current.filter((slug) => slug !== category.slug)
                      : current;
                  }
                  return current.length < 3 ? [...current, category.slug] : current;
                });
              }}
              style={{
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surface,
                borderRadius: 18,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Text style={{ color: selected ? colors.accent : colors.text, fontWeight: "700" }}>
                {category.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {visibilityOptions.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityState={{ selected: visibility === option.value }}
          onPress={() => setVisibility(option.value)}
          style={{
            minHeight: 62,
            borderWidth: 1,
            borderColor:
              visibility === option.value ? colors.accent : colors.border,
            backgroundColor:
              visibility === option.value ? colors.accentSoft : colors.surface,
            borderRadius: 8,
            padding: 12,
            marginBottom: 8,
          }}
        >
          <Text style={{ color: colors.text, fontWeight: "800" }}>
            {option.label}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }}>
            {option.detail}
          </Text>
        </Pressable>
      ))}
      <NetworkButton
        label="Paylaş"
        onPress={submit}
        loading={loading}
        style={{ marginTop: 10 }}
      />
    </NetworkScreen>
  );
}
