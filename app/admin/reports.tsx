import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import { useRouter } from "expo-router";
import type { NetworkPost } from "@shared/network";
import {
  NetworkButton,
  NetworkCard,
  NetworkConfirm,
  NetworkHeader,
  NetworkInlineMessage,
  NetworkScreen,
} from "@/components/network/NetworkUI";
import { EditPostDialog } from "@/components/network/EditPostDialog";
import {
  apiErrorMessage,
  deletePost,
  getReports,
  resolveReport,
} from "@/lib/network-api";
import { useNetworkTheme } from "@/lib/network-theme";
import { useNetworkAuth } from "@/lib/network-auth";
import { safeBack } from "@/lib/safe-back";

type Report = {
  id: number;
  reason: string;
  details: string | null;
  createdAt: string;
  resolvedAt: string | null;
  post?: NetworkPost | null;
};
export default function AdminReportsScreen() {
  const router = useRouter();
  const { colors } = useNetworkTheme();
  const { user } = useNetworkAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<NetworkPost | null>(null);
  const [removing, setRemoving] = useState<NetworkPost | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setReports((await getReports()).reports);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Bildirimler alınamadı."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);
  const resolve = async (id: number) => {
    try {
      await resolveReport(id);
      await load();
    } catch (cause) {
      setError(apiErrorMessage(cause, "Bildirim çözülemedi."));
    }
  };
  const remove = async () => {
    const target = removing;
    setRemoving(null);
    if (!target) return;
    try {
      await deletePost(target.id);
      await load();
    } catch (cause) {
      setError(apiErrorMessage(cause, "Gönderi kaldırılamadı."));
    }
  };
  return (
    <NetworkScreen scroll>
      <NetworkHeader title="İçerik bildirimleri" onBack={() => safeBack(router)} />
      <NetworkInlineMessage message={error} />
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : reports.length === 0 ? (
        <Text style={{ color: colors.muted, lineHeight: 21 }}>
          Henüz moderasyon bildirimi yok.
        </Text>
      ) : (
        reports.map((report) => (
          <NetworkCard key={report.id}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>
              #{report.id} · {report.reason}
            </Text>
            {report.details ? (
              <Text
                style={{ color: colors.muted, lineHeight: 20, marginTop: 6 }}
              >
                {report.details}
              </Text>
            ) : null}
            {report.post ? (
              <>
                <Text style={{ color: colors.muted, marginTop: 14 }}>
                  Bildirilen gönderi #{report.post.id} ·{" "}
                  {report.post.author.displayName}
                </Text>
                <Text
                  style={{
                    color: colors.text,
                    lineHeight: 21,
                    marginVertical: 8,
                  }}
                >
                  {report.post.body || "(Fotoğraf gönderisi)"}
                </Text>
                {user?.canEditContent ? (
                  <>
                    <NetworkButton
                      label="Gönderi metnini düzenle"
                      kind="secondary"
                      onPress={() => setEditing(report.post ?? null)}
                    />
                    <NetworkButton
                      label="Gönderiyi kaldır"
                      kind="danger"
                      onPress={() => setRemoving(report.post ?? null)}
                      style={{ marginTop: 8 }}
                    />
                  </>
                ) : null}
              </>
            ) : null}
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
              {new Date(report.createdAt).toLocaleString("tr-TR")}
            </Text>
            {report.resolvedAt ? (
              <Text style={{ color: colors.success, marginTop: 8 }}>
                Çözüldü
              </Text>
            ) : (
              <NetworkButton
                label="Çözüldü olarak işaretle"
                kind="secondary"
                onPress={() => resolve(report.id)}
                style={{ marginTop: 10 }}
              />
            )}
          </NetworkCard>
        ))
      )}
      {editing ? (
        <EditPostDialog
          key={editing.id}
          post={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            load().catch(() => undefined);
          }}
        />
      ) : null}
      <NetworkConfirm
        visible={Boolean(removing)}
        title="Bildirilen gönderiyi kaldır?"
        body="Gönderi erişime kapatılır. Bu içerik düzenleme işlemi diğer üyenin gönderisini etkiler."
        confirmLabel="Kaldır"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          remove().catch(() => undefined);
        }}
      />
    </NetworkScreen>
  );
}
