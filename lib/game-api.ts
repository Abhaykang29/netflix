"use client";

import type { GameAction, GameApiErrorPayload, GameRoomView } from "@/packages/shared/src";

export class GameApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

async function request<T>(body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/game", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  } catch {
    throw new GameApiError("CONNECTION_LOST", "The connection was lost. Attempting to reopen the investigation…", 0);
  }
  const payload = await response.json() as { ok: boolean; error?: GameApiErrorPayload } & T;
  if (!response.ok || !payload.ok) throw new GameApiError(payload.error?.code ?? "REQUEST_FAILED", payload.error?.message ?? "The academy did not answer.", response.status);
  return payload;
}

export function createRoom(): Promise<{ code: string; hostToken: string; view: GameRoomView }> { return request({ op: "create" }); }
export function joinRoom(code: string, name: string): Promise<{ playerId: string; playerToken: string; view: GameRoomView }> { return request({ op: "join", code, name }); }
export function fetchRoom(input: { code: string; kind: "host" | "player"; token: string; playerId?: string }): Promise<{ view: GameRoomView }> { return request({ op: "state", ...input }); }
export function sendRoomAction(input: { code: string; kind: "host" | "player"; token: string; playerId?: string; action: GameAction }): Promise<{ view: GameRoomView }> { return request({ op: "action", actionId: crypto.randomUUID(), ...input }); }
