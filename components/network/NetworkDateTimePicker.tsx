import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  getCalendarDays,
  isEventDateWithinScheduleWindow,
  isValidEventTime,
  isSameLocalDay,
  MAX_EVENT_SCHEDULE_MS,
} from "@/lib/event-date-time";
import { useNetworkTheme } from "@/lib/network-theme";

const WEEKDAYS = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa"];
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);

type Props = {
  date: Date | null;
  time: string | null;
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string | null) => void;
};

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function parseTime(
  value: string | null,
): { hour: number; minute: number } | null {
  if (!value) return null;
  const [hour, minute] = value.split(":").map(Number);
  return { hour, minute };
}

function getMinuteOptions(
  date: Date | null,
  hour: number,
  now: Date,
): number[] {
  return MINUTES.filter(
    (minute) => !date || isValidEventTime(date, formatTime(hour, minute), now),
  );
}

export function NetworkDateTimePicker({
  date,
  time,
  onDateChange,
  onTimeChange,
}: Props) {
  const { colors, scheme } = useNetworkTheme();
  const [displayMonth, setDisplayMonth] = useState(() =>
    startOfMonth(date ?? new Date()),
  );
  const [openPanel, setOpenPanel] = useState<"date" | "time" | null>(null);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [dayScale] = useState(() => new Animated.Value(1));
  const [timeScale] = useState(() => new Animated.Value(1));
  const [monthOpacity] = useState(() => new Animated.Value(1));
  const calendarDays = useMemo(
    () => getCalendarDays(displayMonth),
    [displayMonth],
  );
  const now = new Date();
  const selectedTime = parseTime(time);
  const currentMonth = startOfMonth(now);
  const latestMonth = startOfMonth(
    new Date(now.getTime() + MAX_EVENT_SCHEDULE_MS),
  );
  const canGoToPreviousMonth = displayMonth.getTime() > currentMonth.getTime();
  const canGoToNextMonth = displayMonth.getTime() < latestMonth.getTime();

  useEffect(() => {
    setDisplayMonth(startOfMonth(date ?? new Date()));
  }, [date]);

  useEffect(() => {
    let active = true;
    const updateReducedMotion = (enabled: boolean) => {
      if (active) setReducedMotion(enabled);
    };
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(updateReducedMotion)
      .catch(() => updateReducedMotion(true));
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      updateReducedMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!reducedMotion) return;
    dayScale.stopAnimation();
    timeScale.stopAnimation();
    monthOpacity.stopAnimation();
    dayScale.setValue(1);
    timeScale.setValue(1);
    monthOpacity.setValue(1);
  }, [dayScale, monthOpacity, reducedMotion, timeScale]);

  const animateSelection = (value: Animated.Value) => {
    if (reducedMotion) return;
    value.stopAnimation();
    value.setValue(0.88);
    Animated.timing(value, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const changeMonth = (offset: number) => {
    const nextMonth = new Date(
      displayMonth.getFullYear(),
      displayMonth.getMonth() + offset,
      1,
    );
    if (nextMonth < currentMonth || nextMonth > latestMonth) return;

    setDisplayMonth(nextMonth);
    if (reducedMotion) return;
    monthOpacity.stopAnimation();
    monthOpacity.setValue(0.78);
    Animated.timing(monthOpacity, {
      toValue: 1,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const selectDate = (selected: Date) => {
    const localDate = new Date(
      selected.getFullYear(),
      selected.getMonth(),
      selected.getDate(),
    );
    onDateChange(localDate);
    if (time && !isValidEventTime(localDate, time)) onTimeChange(null);
    animateSelection(dayScale);
    setOpenPanel(null);
  };

  const selectHour = (hour: number) => {
    const availableMinutes = getMinuteOptions(date, hour, now);
    if (!availableMinutes.length) return;
    const minute =
      selectedTime && availableMinutes.includes(selectedTime.minute)
        ? selectedTime.minute
        : availableMinutes[0];
    onTimeChange(formatTime(hour, minute));
    animateSelection(timeScale);
  };

  const selectMinute = (minute: number) => {
    if (
      !selectedTime ||
      (date &&
        !isValidEventTime(date, formatTime(selectedTime.hour, minute), now))
    ) {
      return;
    }
    onTimeChange(formatTime(selectedTime.hour, minute));
    animateSelection(timeScale);
    setOpenPanel(null);
  };

  const monthLabel = displayMonth.toLocaleDateString("tr-TR", {
    month: "long",
    year: "numeric",
  });
  const dateLabel = date
    ? date.toLocaleDateString("tr-TR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Tarih seçilmedi";

  return (
    <View
      accessibilityLabel="Etkinlik tarih ve saat seçimi"
      style={{
        marginTop: 12,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      }}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: 15,
          fontWeight: "800",
          marginBottom: 8,
        }}
      >
        Tarih ve Saat
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["date", "time"] as const).map((panel) => {
          const selected = openPanel === panel;
          const value = panel === "date" ? dateLabel : (time ?? "Saat seç");
          return (
            <Pressable
              key={panel}
              accessibilityRole="button"
              accessibilityLabel={panel === "date" ? "Tarih seç" : "Saat seç"}
              accessibilityState={{ expanded: selected }}
              onPress={() => setOpenPanel(selected ? null : panel)}
              style={{
                flex: 1,
                minHeight: 50,
                paddingHorizontal: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surface,
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
              }}
            >
              <MaterialIcons
                name={panel === "date" ? "event" : "schedule"}
                size={18}
                color={colors.accent}
              />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: panel === "time" && !time ? colors.muted : colors.text,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                {value}
              </Text>
              <MaterialIcons
                name={selected ? "expand-less" : "expand-more"}
                size={19}
                color={colors.muted}
              />
            </Pressable>
          );
        })}
      </View>

      {openPanel === "date" ? (
        <View style={{ marginTop: 12 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            <Text
              style={{ color: colors.text, fontSize: 15, fontWeight: "800" }}
            >
              Takvim
            </Text>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Önceki ay"
                accessibilityState={{ disabled: !canGoToPreviousMonth }}
                disabled={!canGoToPreviousMonth}
                onPress={() => changeMonth(-1)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.elevated,
                  opacity: canGoToPreviousMonth ? 1 : 0.45,
                }}
              >
                <MaterialIcons
                  name="chevron-left"
                  size={23}
                  color={colors.text}
                />
              </Pressable>
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  minWidth: 120,
                  textAlign: "center",
                  color: colors.text,
                  fontSize: 14,
                  fontWeight: "700",
                  textTransform: "capitalize",
                }}
              >
                {monthLabel}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sonraki ay"
                accessibilityState={{ disabled: !canGoToNextMonth }}
                disabled={!canGoToNextMonth}
                onPress={() => changeMonth(1)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.elevated,
                  opacity: canGoToNextMonth ? 1 : 0.45,
                }}
              >
                <MaterialIcons
                  name="chevron-right"
                  size={23}
                  color={colors.text}
                />
              </Pressable>
            </View>
          </View>

          <Animated.View style={{ opacity: monthOpacity }}>
            <View style={{ flexDirection: "row" }}>
              {WEEKDAYS.map((weekday) => (
                <View
                  key={weekday}
                  style={{
                    width: "14.2857%",
                    height: 32,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: colors.muted,
                      fontSize: 11,
                      fontWeight: "700",
                    }}
                  >
                    {weekday}
                  </Text>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {calendarDays.map((day, index) => {
                if (!day) {
                  return (
                    <View
                      key={`empty-${index}`}
                      accessible={false}
                      style={{ width: "14.2857%", height: 42 }}
                    />
                  );
                }

                const selected = date ? isSameLocalDay(day, date) : false;
                const today = isSameLocalDay(day, now);
                const disabled = !isEventDateWithinScheduleWindow(day, now);
                return (
                  <View
                    key={`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`}
                    style={{
                      width: "14.2857%",
                      height: 42,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Animated.View
                      style={[
                        {
                          width: "100%",
                          maxWidth: 38,
                          height: 38,
                          alignSelf: "center",
                          borderRadius: 19,
                          shadowColor: colors.accent,
                          shadowOpacity: selected
                            ? scheme === "dark"
                              ? 0.24
                              : 0.16
                            : 0,
                          shadowRadius: selected ? 11 : 0,
                          shadowOffset: { width: 0, height: 3 },
                          elevation: selected ? 2 : 0,
                        },
                        selected && { transform: [{ scale: dayScale }] },
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={day.toLocaleDateString("tr-TR", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                        accessibilityState={{ selected, disabled }}
                        disabled={disabled}
                        onPress={() => selectDate(day)}
                        style={{
                          flex: 1,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 19,
                          borderWidth: selected || today ? 1 : 0,
                          borderColor: selected
                            ? colors.accent
                            : today
                              ? colors.border
                              : "transparent",
                          backgroundColor: selected
                            ? colors.accent
                            : "transparent",
                          opacity: disabled ? 0.42 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: selected
                              ? colors.surface
                              : today
                                ? colors.accent
                                : colors.text,
                            fontSize: 13,
                            fontWeight: selected || today ? "800" : "500",
                          }}
                        >
                          {day.getDate()}
                        </Text>
                      </Pressable>
                    </Animated.View>
                  </View>
                );
              })}
            </View>
          </Animated.View>
        </View>
      ) : null}
      {openPanel === "time" ? (
        <View style={{ marginTop: 12 }}>
          <View
            accessibilityLabel="Seçilen saat"
            style={{
              minHeight: 78,
              marginBottom: 12,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.elevated,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
            }}
          >
            <MaterialIcons name="schedule" size={21} color={colors.accent} />
            <Text
              style={{
                color: time ? colors.text : colors.muted,
                fontSize: 32,
                fontWeight: "900",
                fontVariant: ["tabular-nums"],
                letterSpacing: 2,
              }}
            >
              {time ?? "--:--"}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>24 saat</Text>
          </View>
          <Text
            style={{
              color: colors.text,
              fontSize: 15,
              fontWeight: "800",
              marginTop: 12,
              marginBottom: 3,
            }}
          >
            Saat
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>
            Saati seç, ardından 00–59 arasından dakikayı belirle.
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {Array.from({ length: 24 }, (_, hour) => {
              const selected = selectedTime?.hour === hour;
              const disabled = date
                ? getMinuteOptions(date, hour, now).length === 0
                : false;
              return (
                <View
                  key={hour}
                  style={{
                    width: "14.1%",
                    height: 42,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Animated.View
                    style={[
                      {
                        width: "100%",
                        maxWidth: 42,
                        height: 38,
                        alignSelf: "center",
                        borderRadius: 12,
                        shadowColor: colors.accent,
                        shadowOpacity: selected
                          ? scheme === "dark"
                            ? 0.2
                            : 0.14
                          : 0,
                        shadowRadius: selected ? 9 : 0,
                        shadowOffset: { width: 0, height: 2 },
                        elevation: selected ? 2 : 0,
                        transform: [{ scale: selected ? timeScale : 1 }],
                      },
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Saat ${String(hour).padStart(2, "0")}`}
                      accessibilityState={{ selected, disabled }}
                      disabled={disabled}
                      onPress={() => selectHour(hour)}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: selected ? colors.accent : colors.border,
                        backgroundColor: selected
                          ? colors.accentSoft
                          : colors.surface,
                        opacity: disabled ? 0.4 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: selected ? colors.accent : colors.text,
                          fontSize: 12,
                          fontWeight: selected ? "800" : "600",
                        }}
                      >
                        {String(hour).padStart(2, "0")}
                      </Text>
                    </Pressable>
                  </Animated.View>
                </View>
              );
            })}
          </View>

          <Text
            style={{
              color: colors.text,
              fontSize: 13,
              fontWeight: "700",
              marginTop: 8,
              marginBottom: 7,
            }}
          >
            Dakika
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {MINUTES.map((minute) => {
              const selected = selectedTime?.minute === minute;
              const disabled =
                !selectedTime ||
                Boolean(
                  date &&
                  !isValidEventTime(
                    date,
                    formatTime(selectedTime.hour, minute),
                    now,
                  ),
                );
              return (
                <Animated.View
                  key={minute}
                  style={{
                    width: "8%",
                    height: 36,
                    borderRadius: 12,
                    shadowColor: colors.accent,
                    shadowOpacity: selected
                      ? scheme === "dark"
                        ? 0.2
                        : 0.14
                      : 0,
                    shadowRadius: selected ? 9 : 0,
                    shadowOffset: { width: 0, height: 2 },
                    elevation: selected ? 2 : 0,
                    transform: [{ scale: selected ? timeScale : 1 }],
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Dakika ${String(minute).padStart(2, "0")}`}
                    accessibilityState={{ selected, disabled }}
                    disabled={disabled}
                    onPress={() => selectMinute(minute)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: selected ? colors.accent : colors.border,
                      backgroundColor: selected
                        ? colors.accentSoft
                        : colors.surface,
                      opacity: disabled ? 0.42 : 1,
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? colors.accent : colors.text,
                        fontSize: 10,
                        fontWeight: selected ? "800" : "600",
                      }}
                    >
                      {String(minute).padStart(2, "0")}
                    </Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>
            Saat, cihazının yerel saat dilimine göre kaydedilir.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
