import { networkRequest } from "./network-api";

/**
 * Canlı yayın (stream) istemcisi.
 *
 * Medya tarayıcılar arasında WebRTC ile akar; sunucu yalnızca yayın listesini,
 * sohbeti ve sinyalleşmeyi taşır. `sync` çağrısı sohbet + katılımcı + sinyal
 * akışını tek istekte döndürür.
 */

export type StreamRole = "host" | "moderator" | "viewer";

export type StreamSummary = {
  id: string;
  title: string;
  category: string;
  hostId: number;
  hostName: string;
  createdAt: number;
  live: boolean;
  hasVideo: boolean;
  hasScreenShare: boolean;
  viewers: number;
  peakViewers: number;
  chatMessages: number;
  myRole: StreamRole;
  iAmMuted: boolean;
};

export type StreamChatMessage = {
  id: number;
  from: number;
  name: string;
  text: string;
  at: number;
  role: StreamRole;
  deleted: boolean;
};

export type StreamParticipant = {
  id: number;
  displayName: string;
  role: StreamRole;
  mutedUntil: number;
};

export type StreamSignal = {
  id: number;
  from: number;
  type: "offer" | "answer" | "candidate";
  payload: string;
};

export type StreamSyncResult = {
  messages: StreamChatMessage[];
  participants: StreamParticipant[];
  signals: StreamSignal[];
  myRole: StreamRole;
  live: boolean;
  moderators: number[];
};

export type StreamModerationAction =
  | "promote"
  | "demote"
  | "ban"
  | "unban"
  | "mute"
  | "unmute"
  | "delete_message";

export const listStreams = () =>
  networkRequest<{ streams: StreamSummary[] }>("/streams");

export const myStreamStatus = () =>
  networkRequest<{ allowed: boolean; stream: StreamSummary | null }>("/streams/me");

export const createStream = (input: {
  title: string;
  category?: string;
  hasVideo?: boolean;
  hasScreenShare?: boolean;
}) =>
  networkRequest<{ stream: StreamSummary }>("/streams", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const joinStream = (id: string) =>
  networkRequest<{ stream: StreamSummary }>(`/streams/${encodeURIComponent(id)}/join`, {
    method: "POST",
    body: JSON.stringify({}),
  });

export const leaveStream = (id: string) =>
  networkRequest<{ ok: boolean }>(`/streams/${encodeURIComponent(id)}/leave`, {
    method: "POST",
    body: JSON.stringify({}),
  });

export const sendStreamMessage = (id: string, text: string) =>
  networkRequest<{ message: StreamChatMessage }>(
    `/streams/${encodeURIComponent(id)}/chat`,
    { method: "POST", body: JSON.stringify({ text }) },
  );

export const moderateStream = (
  id: string,
  input: {
    action: StreamModerationAction;
    accountId?: number;
    messageId?: number;
    seconds?: number;
    reason?: string;
  },
) =>
  networkRequest<Record<string, unknown>>(
    `/streams/${encodeURIComponent(id)}/moderate`,
    { method: "POST", body: JSON.stringify(input) },
  );

export const syncStream = (
  id: string,
  input: {
    afterMessage: number;
    afterSignal: number;
    signals: Array<{
      to: number;
      type: "offer" | "answer" | "candidate";
      payload: string;
    }>;
  },
) =>
  networkRequest<StreamSyncResult>(`/streams/${encodeURIComponent(id)}/sync`, {
    method: "POST",
    body: JSON.stringify(input),
  });
