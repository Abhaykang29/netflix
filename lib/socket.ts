"use client";

import { io, type Socket } from "socket.io-client";
import type {
  Ack,
  CreateRoomInput,
  CreateRoomResult,
  JoinRoomInput,
  JoinRoomResult,
  PingHostInput,
  PingResult,
  ResumeHostInput,
  RoomState,
} from "@/packages/shared/src";

export interface PlayerPinged {
  playerId: string;
  playerName: string;
  sentAt: number;
}

interface ServerEvents {
  roomState(state: RoomState): void;
  playerPinged(payload: PlayerPinged): void;
}

interface ClientEvents {
  createRoom(input: CreateRoomInput, ack: (value: Ack<CreateRoomResult>) => void): void;
  resumeHost(input: ResumeHostInput, ack: (value: Ack<CreateRoomResult>) => void): void;
  joinRoom(input: JoinRoomInput, ack: (value: Ack<JoinRoomResult>) => void): void;
  pingHost(input: PingHostInput, ack: (value: Ack<PingResult>) => void): void;
}

export type GameSocket = Socket<ServerEvents, ClientEvents>;

let socket: GameSocket | null = null;

function socketUrl(): string {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL.replace(/\/$/, "");
  }
  if (typeof window === "undefined") return "http://localhost:3001";
  return `${window.location.protocol}//${window.location.hostname}:3001`;
}

export function getSocket(): GameSocket {
  socket ??= io(socketUrl(), {
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
  });
  return socket;
}
