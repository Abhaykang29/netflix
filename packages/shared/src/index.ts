import { z } from "zod";

export * from "./case-01";
export * from "./game";
export * from "./multiplayer";

export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 8;
export const ROOM_TTL_MS = 10 * 60 * 1000;

// Alphabet without ambiguous characters (no 0/O/1/I/L).
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const RoomPhase = z.literal("LOBBY");
export type RoomPhase = z.infer<typeof RoomPhase>;

export interface PlayerState {
  id: string;
  name: string;
  connected: boolean;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  players: PlayerState[];
  createdAt: number;
}

export interface CreateRoomResult {
  state: RoomState;
  hostToken: string;
  joinUrl: string;
}

export interface JoinRoomResult {
  state: RoomState;
  playerToken: string;
  playerId: string;
}

export interface PingResult {
  sentAt: number;
}

export const createRoomInputSchema = z.object({
  joinBaseUrl: z.string().min(1).max(2048),
});
export type CreateRoomInput = z.infer<typeof createRoomInputSchema>;

export const resumeHostInputSchema = z.object({
  code: z.string().length(ROOM_CODE_LENGTH),
  hostToken: z.string().min(1),
});
export type ResumeHostInput = z.infer<typeof resumeHostInputSchema>;

export const joinRoomInputSchema = z.object({
  code: z.string().length(ROOM_CODE_LENGTH),
  name: z.string().trim().min(1).max(24).optional(),
  playerToken: z.string().min(1).optional(),
});
export type JoinRoomInput = z.infer<typeof joinRoomInputSchema>;

export const pingHostInputSchema = z.object({});
export type PingHostInput = z.infer<typeof pingHostInputSchema>;

export type AckOk<T> = { ok: true; data: T };
export type AckErr = { ok: false; error: { code: string; message: string } };
export type Ack<T> = AckOk<T> | AckErr;

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function generateRoomCode(randomByte: () => number): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomByte() % CODE_ALPHABET.length];
  }
  return code;
}

export function buildJoinUrl(joinBaseUrl: string, code: string): string {
  return `${joinBaseUrl}${encodeURIComponent(code)}`;
}
