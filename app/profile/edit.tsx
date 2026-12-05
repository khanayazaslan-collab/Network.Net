import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  NetworkButton,
  NetworkField,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { ImageCropper } from "@/components/network/ImageCropper";
import {
  apiErrorMessage,
  patchMe,
  pickedAssetToBase64,
  uploadMedia,
} from "@/lib/network-api";
import { useNetworkAuth } from "@/lib/network-auth";
import { useNetworkTheme } from "@/lib/network-theme";
import { pickFileWeb } from "@/lib/web-file";
import { blobToImageMedia, isAnimatedImage } from "@/lib/network-media-helpers";
import {
  BYTES_PER_MB,
  MAX_AVATAR_PHOTO_BYTES,
  MAX_COVER_IMAGE_BYTES,
  MAX_PROFILE_GIF_BYTES,
} from "@shared/media-limits";

type AnimatedPick = { file: File; uri: string };
import { safeBack } from "@/lib/safe-back";

type CropTarget = "avatar" | "cover";
const CROP_SETTINGS: Record<
  CropTarget,
  { aspect: number; outputWidth: number; title: string }
> = {
  avatar: { aspect: 1, outputWidth: 480, title: "Avatarı kırp (1:1)" },
  cover: { aspect: 3, outputWidth: 1500, title: "Kapağı kırp (3:1)" },
};

export default function EditProfileScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user, setUser } = useNetworkAuth();
  const canUseAnimatedMedia = Boolean(
    user?.canUseAnimatedProfileMedia ||
      user?.role === "admin" ||
      user?.role === "owner" ||
      user?.role === "moderator",
  );
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [avatar, setAvatar] = useState<ImagePicker.ImagePickerAsset | null>(
    null,
  );
  const [cover, setCover] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [avatarAnim, setAvatarAnim] = useState<AnimatedPick | null>(null);
  const [coverAnim, setCoverAnim] = useState<AnimatedPick | null>(null);
  const [cropping, setCropping] = useState<{
    target: CropTarget;
    file: File;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pick = async (target: CropTarget) => {
    setError(null);
    const setAsset = target === "avatar" ? setAvatar : setCover;
    if (Platform.OS === "web") {
      const accept = canUseAnimatedMedia
        ? "image/jpeg,image/png,image/webp,image/gif"
        : "image/jpeg,image/png,image/webp";
      const file = await pickFileWeb(accept);
      if (!file) return;
      const gif = file.type.toLowerCase() === "image/gif";
      const maxBytes =
        target === "cover"
          ? MAX_COVER_IMAGE_BYTES
          : gif
            ? MAX_PROFILE_GIF_BYTES
            : MAX_AVATAR_PHOTO_BYTES;
      if (file.size > maxBytes) {
        setError(
          `${target === "cover" ? "Kapak" : gif ? "GIF avatar" : "Profil fotoğrafı"} en fazla ${Math.round(maxBytes / BYTES_PER_MB)} MB olabilir.`,
        );
        return;
      }
      if (await isAnimatedImage(file)) {
        if (!canUseAnimatedMedia) {
          setError("Profil GIF'i yalnızca yönetici, moderatör veya premium hesaplarda kullanılabilir.");
          return;
        }
        // Animasyon kırpma sırasında kaybolabileceğinden dosyayı olduğu gibi yükle.
        const picked = { file, uri: URL.createObjectURL(file) };
        if (target === "avatar") {
          setAvatarAnim(picked);
          setAvatar(null);
        } else {
          setCoverAnim(picked);
          setCover(null);
        }
        return;
      }
      setCropping({ target, file });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: target === "avatar" ? [1, 1] : [3, 1],
      quality: 1,
      selectionLimit: 1,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const gif = asset.mimeType === "image/gif";
      if (gif && !canUseAnimatedMedia) {
        setError("Profil GIF'i yalnızca yönetici, moderatör veya premium hesaplarda kullanılabilir.");
        return;
      }
      const maxBytes =
        target === "cover"
          ? MAX_COVER_IMAGE_BYTES
          : gif
            ? MAX_PROFILE_GIF_BYTES
            : MAX_AVATAR_PHOTO_BYTES;
      if (asset.fileSize && asset.fileSize > maxBytes) {
        setError(
          `${target === "cover" ? "Kapak" : gif ? "GIF avatar" : "Profil fotoğrafı"} en fazla ${Math.round(maxBytes / BYTES_PER_MB)} MB olabilir.`,
        );
        return;
      }
      setAsset(asset);
    }
  };

  const pickAnimatedNative = async (target: CropTarget) => {
    setError(null);
    if (!canUseAnimatedMedia) {
      setError("Profil GIF'i yalnızca yönetici, moderatör veya premium hesaplarda kullanılabilir.");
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
    if (asset.mimeType !== "image/gif") {
      setError("Lütfen GIF dosyası seç.");
      return;
    }
    const maxBytes =
      target === "avatar" ? MAX_PROFILE_GIF_BYTES : MAX_COVER_IMAGE_BYTES;
    if (asset.fileSize && asset.fileSize > maxBytes) {
      setError(`GIF en fazla ${Math.round(maxBytes / BYTES_PER_MB)} MB olabilir.`);
      return;
    }
    if (target === "avatar") setAvatar(asset);
    else setCover(asset);
  };

  const save = async () => {
    setError(null);
    if (!displayName.trim()) return setError("Görünen ad gerekli.");
    setLoading(true);
    try {
      let avatarId = user?.avatarId ?? null;
      let coverId = user?.coverId ?? null;
      if (avatarAnim) {
        const avatarMaxBytes =
          avatarAnim.file.type.toLowerCase() === "image/gif"
            ? MAX_PROFILE_GIF_BYTES
            : MAX_AVATAR_PHOTO_BYTES;
        const encoded = await blobToImageMedia(avatarAnim.file, avatarMaxBytes);
        avatarId = (await uploadMedia(encoded.data, encoded.mimeType, "avatar"))
          .mediaId;
      } else if (avatar) {
        const avatarMaxBytes =
          avatar.mimeType === "image/gif"
            ? MAX_PROFILE_GIF_BYTES
            : MAX_AVATAR_PHOTO_BYTES;
        const encoded = await pickedAssetToBase64(avatar, avatarMaxBytes);
        avatarId = (await uploadMedia(encoded.data, encoded.mimeType, "avatar"))
          .mediaId;
      }
      if (coverAnim) {
        const encoded = await blobToImageMedia(
          coverAnim.file,
          MAX_COVER_IMAGE_BYTES,
        );
        coverId = (await uploadMedia(encoded.data, encoded.mimeType, "cover"))
          .mediaId;
      } else if (cover) {
        const encoded = await pickedAssetToBase64(cover, MAX_COVER_IMAGE_BYTES);
        coverId = (await uploadMedia(encoded.data, encoded.mimeType, "cover"))
          .mediaId;
      }
      const result = await patchMe({
        displayName: displayName.trim(),
        bio: bio.trim(),
        avatarId,
        coverId,
      });
      setUser(result.user);
      safeBack(router);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Profil kaydedilemedi."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <NetworkScreen scroll>
      <NetworkHeader title="Profili düzenle" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      <NetworkField
        label="Görünen ad"
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
      />
      <NetworkField
        label="Biyografi"
        value={bio}
        onChangeText={setBio}
        placeholder="Kendinden kısaca bahset"
        multiline
        maxLength={2000}
      />
      <NetworkButton
        label="Avatar seç"
        kind="secondary"
        onPress={() => pick("avatar")}
        icon="person"
      />
      {avatarAnim || avatar ? (
        <Image
          source={{ uri: (avatarAnim?.uri ?? avatar?.uri) as string }}
          style={{
            width: 104,
            height: 104,
            borderRadius: 52,
            marginTop: 12,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
      ) : null}
      <Text
        style={{
          color: colors.muted,
          fontSize: 13,
          lineHeight: 19,
          marginTop: 6,
          marginBottom: 13,
        }}
      >
        Fotoğraf avatarı en fazla 50 MB, GIF avatarı en fazla 100 MB, kapak en fazla 100 MB olabilir (JPEG, PNG, WebP, GIF).
        {Platform.OS === "web"
          ? ` Fotoğrafı seçtikten sonra kırpabilirsin (avatar 1:1, kapak 3:1). GIF yalnızca yönetici, moderatör ve premium hesaplarda kullanılabilir; animasyon korunur. Hareketli görsel en çok 2000×2000 piksel ve 400 kare olabilir.`
          : ""}
      </Text>
      {Platform.OS !== "web" && canUseAnimatedMedia ? (
        <NetworkButton
          label="GIF avatar seç"
          kind="quiet"
          onPress={() => pickAnimatedNative("avatar")}
          icon="gif"
        />
      ) : null}
      <NetworkButton
        label="Kapak seç"
        kind="secondary"
        onPress={() => pick("cover")}
        icon="photo"
      />
      {coverAnim || cover ? (
        <View style={{ width: "100%", maxWidth: 680 }}>
          <Image
            source={{ uri: (coverAnim?.uri ?? cover?.uri) as string }}
            style={{
              width: "100%",
              aspectRatio: 3,
              borderRadius: 8,
              marginTop: 12,
            }}
          />
        </View>
      ) : null}
      {Platform.OS !== "web" && canUseAnimatedMedia ? (
        <NetworkButton
          label="GIF kapak seç"
          kind="quiet"
          onPress={() => pickAnimatedNative("cover")}
          icon="gif"
        />
      ) : null}
      <NetworkButton
        label="Kaydet"
        onPress={save}
        loading={loading}
        style={{ marginTop: 20 }}
      />
      {cropping ? (
        <ImageCropper
          file={cropping.file}
          aspect={CROP_SETTINGS[cropping.target].aspect}
          outputWidth={CROP_SETTINGS[cropping.target].outputWidth}
          title={CROP_SETTINGS[cropping.target].title}
          onCancel={() => setCropping(null)}
          onDone={(result) => {
            const asset = {
              uri: result.uri,
              base64: result.base64,
              mimeType: "image/jpeg",
              width: CROP_SETTINGS[cropping.target].outputWidth,
              height: Math.round(
                CROP_SETTINGS[cropping.target].outputWidth /
                  CROP_SETTINGS[cropping.target].aspect,
              ),
            } as ImagePicker.ImagePickerAsset;
            if (cropping.target === "avatar") {
              setAvatar(asset);
              setAvatarAnim(null);
            } else {
              setCover(asset);
              setCoverAnim(null);
            }
            setCropping(null);
          }}
        />
      ) : null}
    </NetworkScreen>
  );
}
