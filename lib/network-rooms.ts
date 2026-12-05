import { networkRequest } from "./network-api";

export type RoomKind = "voice" | "video" | "text";
export type RoomMessage = {
  id: number;
  from: number;
  name: string;
  text: string;
  at: number;
};
export type RoomMember = {
  id: number;
  displayName: string;
  avatarId: number | null;
  role?: "member" | "admin" | "owner" | "moderator";
  forcedAudioOff?: boolean;
  forcedVideoOff?: boolean;
};
export type RoomSummary = {
  id: string;
  name: string;
  kind: RoomKind;
  createdBy: number;
  count: number;
  max: number;
  locked: boolean;
  participants: RoomMember[];
};
export type OutgoingSignal = {
  to: number;
  type: "offer" | "answer" | "candidate";
  payload: string;
};
export type IncomingSignal = {
  id: number;
  from: number;
  type: "offer" | "answer" | "candidate";
  payload: string;
};

export type RoomIceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};
export type RoomHighlight = {
  id: number;
  roomId: string;
  creatorId: number;
  creatorName: string;
  title: string;
  body: string;
  createdAt: string;
};

export const getRoomIceServers = () =>
  networkRequest<{ iceServers: RoomIceServer[]; turnConfigured: boolean }>("/rooms/ice-servers");

export const listRooms = () =>
  networkRequest<{ rooms: RoomSummary[] }>("/rooms");

export const createRoom = (
  name: string,
  kind: RoomKind,
  password?: string,
  clubId?: number,
) => networkRequest<{ room: RoomSummary }>("/rooms", {
  method: "POST",
  body: JSON.stringify({ name, kind, ...(password ? { password } : {}), ...(clubId ? { clubId } : {}) }),
});

export const joinRoom = (id: string, password?: string) =>
  networkRequest<{ room: RoomSummary }>(`/rooms/${id}/join`, {
    method: "POST",
    body: JSON.stringify(password ? { password } : {}),
  });

export const sendRoomMessage = (id: string, text: string) =>
  networkRequest<{ ok: boolean }>(`/rooms/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });

export const leaveRoom = (id: string) =>
  networkRequest<{ ok: boolean }>(`/rooms/${id}/leave`, { method: "POST" });

export const closeRoom = (id: string) =>
  networkRequest<{ ok: boolean }>(`/rooms/${id}/close`, { method: "POST" });

export const getRoomHighlights = (id: string) =>
  networkRequest<{ highlights: RoomHighlight[] }>(`/rooms/${encodeURIComponent(id)}/highlights`);

export const createRoomHighlight = (id: string, title: string, body: string) =>
  networkRequest<{ highlightId: number }>(`/rooms/${encodeURIComponent(id)}/highlights`, {
    method: "POST",
    body: JSON.stringify({ title, body }),
  });

export const kickRoomParticipant = (id: string, accountId: number) =>
  networkRequest<{ ok: boolean }>(
    `/rooms/${id}/participants/${accountId}/kick`,
    { method: "POST" },
  );

export const setRoomParticipantMedia = (
  id: string,
  accountId: number,
  input: { audioOff?: boolean; videoOff?: boolean },
) =>
  networkRequest<{ participant: RoomMember }>(
    `/rooms/${id}/participants/${accountId}/media`,
    { method: "PATCH", body: JSON.stringify(input) },
  );

export const syncRoom = (
  id: string,
  after: number,
  signals: OutgoingSignal[],
  afterMessage = 0,
) =>
  networkRequest<{
    participants: RoomMember[];
    signals: IncomingSignal[];
    messages: RoomMessage[];
  }>(`/rooms/${id}/sync`, {
    method: "POST",
    body: JSON.stringify({ after, afterMessage, signals }),
  });
