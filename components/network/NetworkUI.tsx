import { MaterialIcons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
import { useNetworkTheme } from "@/lib/network-theme";
import { MenuButton, useOpenNavigationDrawer } from "./NavigationContext";
import {
  fetchNetworkMedia,
  networkMediaHeaders,
  networkMediaUrl,
} from "@/lib/network-api";

export function NetworkScreen({
  children,
  scroll = false,
  contentStyle,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: object;
}) {
  const { colors } = useNetworkTheme();
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let mounted = true;
    let pulse: Animated.CompositeAnimation | null = null;
    const start = (reduced: boolean) => {
      pulse?.stop();
      if (!mounted || reduced) return;
      pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 4200, useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0, duration: 4200, useNativeDriver: true }),
        ]),
      );
      pulse.start();
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(start).catch(() => start(false));
    const motionListener = AccessibilityInfo.addEventListener("reduceMotionChanged", start);
    return () => {
      mounted = false;
      pulse?.stop();
      motionListener.remove();
    };
  }, [glow]);
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.12] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.035, 0.09] });
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[networkUIStyles.scrollContent, contentStyle]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[networkUIStyles.screenContent, contentStyle]}>
      {children}
    </View>
  );
  return (
    <View
      style={[networkUIStyles.screen, { backgroundColor: colors.background, overflow: "hidden" }]}
    >
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: -95, right: -75, width: 250, height: 250, borderRadius: 125, backgroundColor: colors.navy, opacity: glowOpacity, transform: [{ scale: glowScale }], shadowColor: colors.navy, shadowOpacity: 0.8, shadowRadius: 48, elevation: 8 }} />
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", bottom: -125, left: -95, width: 270, height: 270, borderRadius: 135, backgroundColor: colors.accent, opacity: glowOpacity, transform: [{ scale: glowScale }], shadowColor: colors.accent, shadowOpacity: 0.65, shadowRadius: 54, elevation: 7 }} />
      {content}
    </View>
  );
}

export function NetworkHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const { colors, fontFamily } = useNetworkTheme();
  const openNavigation = useOpenNavigationDrawer();
  return (
    <View style={networkUIStyles.header}>
      {openNavigation ? <MenuButton onPress={openNavigation} /> : null}
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          hitSlop={8}
          onPress={onBack}
          style={networkUIStyles.iconButton}
        >
          <MaterialIcons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
      ) : (
        <View style={networkUIStyles.headerMark}>
          <Text
            style={[networkUIStyles.headerMarkText, { color: colors.accent }]}
          >
            N
          </Text>
        </View>
      )}
      <View style={networkUIStyles.headerCopy}>
        <Text
          style={[
            networkUIStyles.headerTitle,
            { color: colors.text, fontFamily },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[networkUIStyles.headerSubtitle, { color: colors.muted }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? <View style={networkUIStyles.headerSpacer} />}
    </View>
  );
}

export function NetworkCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: object;
}) {
  const { colors, radius, scheme } = useNetworkTheme();
  return (
    <View
      style={[
        networkUIStyles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius,
          shadowColor: scheme === "dark" ? "#000000" : colors.navy,
          shadowOpacity: scheme === "dark" ? 0.28 : 0.1,
          shadowRadius: scheme === "dark" ? 14 : 16,
          shadowOffset: { width: 0, height: scheme === "dark" ? 5 : 4 },
          elevation: scheme === "dark" ? 3 : 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function NetworkButton({
  label,
  onPress,
  kind = "primary",
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "quiet" | "danger";
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ComponentProps<typeof MaterialIcons>["name"];
  style?: object;
}) {
  const { colors, radius, fontFamily, scheme } = useNetworkTheme();
  const pressScale = useRef(new Animated.Value(1)).current;
  const palette =
    kind === "primary"
      ? {
          backgroundColor: colors.accent,
          color: colors.surface,
          borderColor: colors.accent,
        }
      : kind === "danger"
        ? {
            backgroundColor: colors.error,
            color: colors.surface,
            borderColor: colors.error,
          }
        : kind === "secondary"
          ? {
              backgroundColor: colors.accentSoft,
              color: colors.accent,
              borderColor: colors.border,
            }
          : {
              backgroundColor: "transparent",
              color: colors.accent,
              borderColor: "transparent",
            };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => Animated.spring(pressScale, { toValue: 0.97, useNativeDriver: true, speed: 24, bounciness: 5 }).start()}
      onPressOut={() => Animated.spring(pressScale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 5 }).start()}
      style={({ pressed }) => [
        networkUIStyles.button,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
          borderRadius: radius,
          opacity: pressed ? 0.78 : disabled ? 0.5 : 1,
          shadowColor: kind === "primary" ? colors.accent : "transparent",
          shadowOpacity:
            kind === "primary" ? (scheme === "dark" ? 0.2 : 0.16) : 0,
          shadowRadius: kind === "primary" ? 16 : 0,
          shadowOffset: { width: 0, height: 4 },
          elevation: kind === "primary" ? 3 : 0,
        },
        style,
      ]}
    >
      <Animated.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, transform: [{ scale: pressScale }] }}>
      {loading ? (
        <ActivityIndicator color={palette.color} size="small" />
      ) : icon ? (
        <MaterialIcons name={icon} size={18} color={palette.color} />
      ) : null}
      <Text
        style={[
          networkUIStyles.buttonText,
          { color: palette.color, fontFamily },
        ]}
      >
        {label}
      </Text>
      </Animated.View>
    </Pressable>
  );
}

export function NetworkField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = "none",
  error,
  multiline = false,
  maxLength,
  editable = true,
  ...rest
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  error?: string | null;
  multiline?: boolean;
  maxLength?: number;
  editable?: boolean;
} & Pick<
  TextInputProps,
  "textContentType" | "autoComplete" | "onSubmitEditing" | "returnKeyType"
>) {
  const { colors } = useNetworkTheme();
  return (
    <View style={networkUIStyles.fieldGroup}>
      <Text style={[networkUIStyles.fieldLabel, { color: colors.text }]}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        spellCheck={false}
        multiline={multiline}
        maxLength={maxLength}
        editable={editable}
        style={[
          networkUIStyles.input,
          {
            color: colors.text,
            borderColor: error ? colors.error : colors.border,
            backgroundColor: colors.surface,
          },
          multiline && networkUIStyles.multiline,
        ]}
        {...rest}
      />
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[networkUIStyles.errorText, { color: colors.error }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function NetworkInlineMessage({
  message,
  kind = "error",
}: {
  message?: string | null;
  kind?: "error" | "success" | "info";
}) {
  const { colors } = useNetworkTheme();
  if (!message) return null;
  const color =
    kind === "error"
      ? colors.error
      : kind === "success"
        ? colors.success
        : colors.accent;
  return (
    <View
      accessibilityRole={kind === "error" ? "alert" : "text"}
      style={[
        networkUIStyles.message,
        { backgroundColor: `${color}18`, borderColor: color },
      ]}
    >
      <Text style={[networkUIStyles.messageText, { color }]}>{message}</Text>
    </View>
  );
}

export function NetworkEmpty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  const { colors } = useNetworkTheme();
  return (
    <View style={networkUIStyles.empty}>
      <Text style={[networkUIStyles.emptyTitle, { color: colors.text }]}>
        {title}
      </Text>
      <Text style={[networkUIStyles.emptyBody, { color: colors.muted }]}>
        {body}
      </Text>
      {action}
    </View>
  );
}

export function NetworkAvatar({
  name,
  mediaId,
  size = 48,
  animated = false,
}: {
  name: string;
  mediaId: number | null;
  size?: number;
  /** Profil sayfasında hareketli avatar (GIF/animasyonlu WebP) oynatılır; listelerde ilk kare gösterilir. */
  animated?: boolean;
}) {
  const { colors } = useNetworkTheme();
  // Web: avatarın üzerine gelince hareketli sürüm oynar (Discord gibi).
  const [hover, setHover] = useState(false);
  const hoverProps =
    Platform.OS === "web"
      ? ({
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
        } as object)
      : {};
  return (
    <View
      {...hoverProps}
      style={[
        networkUIStyles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.accentSoft,
          borderColor: colors.border,
        },
      ]}
    >
      {mediaId ? (
        <NetworkImage
          mediaId={mediaId}
          animated={animated || hover}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text
          style={[
            networkUIStyles.avatarText,
            { color: colors.accent, fontSize: Math.max(14, size / 2.5) },
          ]}
        >
          {name.trim().slice(0, 1).toUpperCase() || "N"}
        </Text>
      )}
    </View>
  );
}

export function NetworkRemoteImage({
  mediaId,
  style,
  accessibilityLabel = "Paylaşılan görsel",
  animated = false,
}: {
  mediaId: number;
  style?: object;
  accessibilityLabel?: string;
  animated?: boolean;
}) {
  const [source, setSource] = useState<ImageSourcePropType | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        if (Platform.OS !== "web") {
          const uri = await networkMediaUrl(mediaId, !animated);
          const headers = await networkMediaHeaders();
          if (active) setSource({ uri, headers });
          return;
        }
        const blob = await fetchNetworkMedia(mediaId, !animated);
        objectUrl = URL.createObjectURL(blob);
        if (active) setSource({ uri: objectUrl });
      } catch {
        if (active) setSource(null);
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId, animated]);
  if (!source)
    return (
      <View style={[networkUIStyles.imagePlaceholder, style]}>
        <MaterialIcons name="image" size={24} color="#736D5A" />
      </View>
    );
  if (animated && Platform.OS !== "web") {
    // expo-image: iOS ve Android'de GIF/animasyonlu WebP'yi sonsuz döngüyle oynatır.
    return (
      <ExpoImage
        accessibilityLabel={accessibilityLabel}
        source={source as { uri: string; headers?: Record<string, string> }}
        style={style as object}
        contentFit="cover"
        autoplay
      />
    );
  }
  return (
    <Image
      accessibilityLabel={accessibilityLabel}
      source={source}
      style={style}
      resizeMode="cover"
    />
  );
}

export function NetworkImage(
  props: React.ComponentProps<typeof NetworkRemoteImage>,
) {
  return <NetworkRemoteImage {...props} />;
}

export function NetworkSwitchRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { colors } = useNetworkTheme();
  return (
    <View style={networkUIStyles.switchRow}>
      <View style={networkUIStyles.switchCopy}>
        <Text style={[networkUIStyles.switchLabel, { color: colors.text }]}>
          {label}
        </Text>
        {description ? (
          <Text
            style={[networkUIStyles.switchDescription, { color: colors.muted }]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

export function NetworkConfirm({
  visible,
  title,
  body,
  confirmLabel = "Onayla",
  danger = false,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { colors } = useNetworkTheme();
  const prompted = useRef(false);
  useEffect(() => {
    if (!visible) {
      prompted.current = false;
      return;
    }
    if (Platform.OS === "web" || prompted.current) return;
    prompted.current = true;
    Alert.alert(title, body, [
      { text: "Vazgeç", style: "cancel", onPress: onCancel },
      {
        text: confirmLabel,
        style: danger ? "destructive" : "default",
        onPress: onConfirm,
      },
    ]);
  }, [body, confirmLabel, danger, onCancel, onConfirm, title, visible]);
  if (!visible) return null;
  if (Platform.OS !== "web") return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={networkUIStyles.modalBackdrop}>
        <View
          style={[
            networkUIStyles.modalCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[networkUIStyles.modalTitle, { color: colors.text }]}>
            {title}
          </Text>
          <Text style={[networkUIStyles.modalBody, { color: colors.muted }]}>
            {body}
          </Text>
          <View style={networkUIStyles.modalActions}>
            <NetworkButton label="Vazgeç" kind="quiet" onPress={onCancel} />
            <NetworkButton
              label={confirmLabel}
              kind={danger ? "danger" : "primary"}
              onPress={onConfirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function askNativeConfirmation(
  title: string,
  body: string,
  onConfirm: () => void,
) {
  if (Platform.OS === "web") return false;
  Alert.alert(title, body, [
    { text: "Vazgeç", style: "cancel" },
    { text: "Onayla", style: "destructive", onPress: onConfirm },
  ]);
  return true;
}

const networkUIStyles = StyleSheet.create({
  screen: { flex: 1 },
  screenContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120 },
  header: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
  },
  headerCopy: { flex: 1 },
  headerTitle: { fontFamily: "serif", fontSize: 25, fontWeight: "700" },
  headerSubtitle: { fontSize: 13, marginTop: 3 },
  headerMark: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#1B4B5A",
  },
  headerMarkText: { fontFamily: "serif", fontSize: 22, fontWeight: "700" },
  headerSpacer: { width: 34 },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, marginBottom: 12 },
  button: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  buttonText: { fontSize: 15, fontWeight: "700" },
  fieldGroup: { marginBottom: 14 },
  fieldLabel: { fontSize: 14, fontWeight: "700", marginBottom: 7 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 16,
  },
  multiline: { minHeight: 110, textAlignVertical: "top" },
  errorText: { marginTop: 5, fontSize: 13 },
  message: { borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 14 },
  messageText: { fontSize: 14, lineHeight: 20 },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 56,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontFamily: "serif",
    fontSize: 21,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 310,
  },
  emptyAction: { marginTop: 18 },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    overflow: "hidden",
  },
  avatarText: { fontWeight: "800" },
  imagePlaceholder: {
    backgroundColor: "#E6DCC4",
    alignItems: "center",
    justifyContent: "center",
  },
  switchRow: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 8,
  },
  switchCopy: { flex: 1 },
  switchLabel: { fontSize: 15, fontWeight: "700" },
  switchDescription: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: { fontFamily: "serif", fontSize: 22, fontWeight: "700" },
  modalBody: { fontSize: 15, lineHeight: 22, marginTop: 8 },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 18,
  },
  scroll: { flex: 1 },
});
