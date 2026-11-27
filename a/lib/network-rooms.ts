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

export const listRooms = () =>
  networkRequest<{ rooms: RoomSummary[] }>("/rooms");

export const createRoom = (name: string, kind: RoomKind, password?: string) =>
  networkRequest<{ room: RoomSummary }>("/rooms", {
    method: "POST",
    body: JSON.stringify(password ? { name, kind, password } : { name, kind }),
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
