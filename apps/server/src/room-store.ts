import { createHash, randomBytes } from "node:crypto";
import {
  MAX_PLAYERS,
  ROOM_TTL_MS,
  buildJoinUrl,
  generateRoomCode,
  normalizeCode,
} from "../../../packages/shared/src/index";
import type {
  CreateRoomInput,
  CreateRoomResult,
  JoinRoomInput,
  JoinRoomResult,
  PingResult,
  ResumeHostInput,
  RoomState,
} from "../../../packages/shared/src/index";

export interface StoreClock {
  now(): number;
}

export interface RandomSource {
  byte(): number;
  token(): string;
}

export const defaultRandom: RandomSource = {
  byte: () => randomBytes(1)[0],
  token: () => createHash("sha256").update(randomBytes(32)).digest("hex"),
};

interface InternalPlayer {
  id: string;
  name: string;
  token: string;
  connected: boolean;
}

interface InternalRoom {
  code: string;
  createdAt: number;
  hostToken: string;
  hostConnected: boolean;
  players: InternalPlayer[];
  emptySince: number | null;
}

export class RoomStore {
  private readonly rooms = new Map<string, InternalRoom>();

  constructor(
    private readonly clock: StoreClock,
    private readonly random: RandomSource = defaultRandom,
    private readonly roomTtlMs = ROOM_TTL_MS,
  ) {}

  createRoom(input: CreateRoomInput): CreateRoomResult {
    const code = this.allocateCode();
    const now = this.clock.now();
    const room: InternalRoom = {
      code,
      createdAt: now,
      hostToken: this.random.token(),
      hostConnected: true,
      players: [],
      emptySince: null,
    };
    this.rooms.set(code, room);
    return {
      state: this.toState(room),
      hostToken: room.hostToken,
      joinUrl: buildJoinUrl(input.joinBaseUrl, code),
    };
  }

  resumeHost(input: ResumeHostInput): RoomState {
    const room = this.getRoomOrThrow(normalizeCode(input.code));
    if (room.hostToken !== input.hostToken) {
      throw new StoreError("FORBIDDEN", "Invalid host token");
    }
    room.hostConnected = true;
    this.refreshEmpty(room);
    return this.toState(room);
  }

  joinRoom(input: JoinRoomInput): JoinRoomResult {
    const code = normalizeCode(input.code);
    const room = this.getRoomOrThrow(code);
    if (input.playerToken) {
      const existing = room.players.find((p) => p.token === input.playerToken);
      if (!existing) {
        throw new StoreError("NOT_FOUND", "Unknown player token");
      }
      existing.connected = true;
      this.refreshEmpty(room);
      return {
        state: this.toState(room),
        playerToken: existing.token,
        playerId: existing.id,
      };
    }

    if (room.players.length >= MAX_PLAYERS) {
      throw new StoreError("ROOM_FULL", `Room is full (max ${MAX_PLAYERS})`);
    }
    const baseName = (input.name ?? "").trim();
    if (!baseName) {
      throw new StoreError("INVALID_NAME", "A display name is required");
    }
    const name = this.uniqueName(room, baseName);
    const player = {
      id: this.random.token(),
      name,
      token: this.random.token(),
      connected: true,
    };
    room.players.push(player);
    this.refreshEmpty(room);
    return {
      state: this.toState(room),
      playerToken: player.token,
      playerId: player.id,
    };
  }

  pingHost(): PingResult {
    return { sentAt: this.clock.now() };
  }

  disconnectPlayer(code: string, playerId: string): void {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (player) player.connected = false;
    this.refreshEmpty(room);
  }

  disconnectHost(code: string): void {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) return;
    room.hostConnected = false;
    this.refreshEmpty(room);
  }

  /** Removes rooms where host and every player have been gone past the TTL. */
  pruneExpiredRooms(): number {
    const now = this.clock.now();
    let removed = 0;
    for (const [code, room] of this.rooms) {
      if (
        !room.hostConnected &&
        room.players.every((p) => !p.connected) &&
        room.emptySince !== null &&
        now - room.emptySince >= this.roomTtlMs
      ) {
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }

  hasRoom(code: string): boolean {
    return this.rooms.has(normalizeCode(code));
  }

  getState(code: string): RoomState | null {
    const room = this.rooms.get(normalizeCode(code));
    return room ? this.toState(room) : null;
  }

  private allocateCode(): string {
    for (;;) {
      const code = generateRoomCode(() => this.random.byte());
      if (!this.rooms.has(code)) return code;
    }
  }

  private uniqueName(room: InternalRoom, base: string): string {
    const taken = new Set(
      room.players.map((p) => p.name.toLowerCase()),
    );
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  private refreshEmpty(room: InternalRoom): void {
    const empty =
      !room.hostConnected && room.players.every((p) => !p.connected);
    if (empty && room.emptySince === null) {
      room.emptySince = this.clock.now();
    } else if (!empty) {
      room.emptySince = null;
    }
  }

  private getRoomOrThrow(code: string): InternalRoom {
    const room = this.rooms.get(code);
    if (!room) throw new StoreError("NOT_FOUND", `Room ${code} not found`);
    return room;
  }

  private toState(room: InternalRoom): RoomState {
    // Tokens are intentionally excluded from the public state.
    return {
      code: room.code,
      phase: "LOBBY",
      createdAt: room.createdAt,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
      })),
    };
  }
}

export class StoreError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "StoreError";
  }
}
