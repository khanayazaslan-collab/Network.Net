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
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [avatar, setAvatar] = useState<ImagePicker.ImagePickerAsset | null>(
    null,
  );
  const [cover, setCover] = useState<ImagePicker.ImagePickerAsset | null>(null);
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
      const file = await pickFileWeb("image/jpeg,image/png,image/webp");
      if (file) setCropping({ target, file });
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
    if (!result.canceled && result.assets[0]) setAsset(result.assets[0]);
  };

  const save = async () => {
    setError(null);
    if (!displayName.trim()) return setError("Görünen ad gerekli.");
    setLoading(true);
    try {
      let avatarId = user?.avatarId ?? null;
      let coverId = user?.coverId ?? null;
      if (avatar) {
        const encoded = await pickedAssetToBase64(avatar);
        avatarId = (await uploadMedia(encoded.data, encoded.mimeType, "avatar"))
          .mediaId;
      }
      if (cover) {
        const encoded = await pickedAssetToBase64(cover);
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
      {avatar ? (
        <Image
          source={{ uri: avatar.uri }}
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
        Görseller JPEG, PNG veya WebP ve en fazla 5 MiB olabilir.
        {Platform.OS === "web"
          ? " Seçtikten sonra istediğin şekilde kırpabilirsin (avatar 1:1, kapak 3:1)."
          : ""}
      </Text>
      <NetworkButton
        label="Kapak seç"
        kind="secondary"
        onPress={() => pick("cover")}
        icon="photo"
      />
      {cover ? (
        <View style={{ width: "100%", maxWidth: 680 }}>
          <Image
            source={{ uri: cover.uri }}
            style={{
              width: "100%",
              aspectRatio: 3,
              borderRadius: 8,
              marginTop: 12,
            }}
          />
        </View>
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
            if (cropping.target === "avatar") setAvatar(asset);
            else setCover(asset);
            setCropping(null);
          }}
        />
      ) : null}
    </NetworkScreen>
  );
}
