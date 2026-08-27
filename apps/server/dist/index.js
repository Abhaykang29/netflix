// apps/server/src/server.ts
import { createServer } from "node:http";
import { Server as SocketServer } from "socket.io";

// packages/shared/src/index.ts
import { z } from "zod";
var ROOM_CODE_LENGTH = 4;
var MAX_PLAYERS = 8;
var ROOM_TTL_MS = 10 * 60 * 1e3;
var CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
var RoomPhase = z.literal("LOBBY");
var createRoomInputSchema = z.object({
  joinBaseUrl: z.string().min(1).max(2048)
});
var resumeHostInputSchema = z.object({
  code: z.string().length(ROOM_CODE_LENGTH),
  hostToken: z.string().min(1)
});
var joinRoomInputSchema = z.object({
  code: z.string().length(ROOM_CODE_LENGTH),
  name: z.string().trim().min(1).max(24).optional(),
  playerToken: z.string().min(1).optional()
});
var pingHostInputSchema = z.object({});
function normalizeCode(raw) {
  return raw.trim().toUpperCase();
}
function generateRoomCode(randomByte) {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomByte() % CODE_ALPHABET.length];
  }
  return code;
}
function buildJoinUrl(joinBaseUrl, code) {
  return `${joinBaseUrl}${encodeURIComponent(code)}`;
}

// apps/server/src/room-store.ts
import { createHash, randomBytes } from "node:crypto";
var defaultRandom = {
  byte: () => randomBytes(1)[0],
  token: () => createHash("sha256").update(randomBytes(32)).digest("hex")
};
var RoomStore = class {
  constructor(clock, random = defaultRandom, roomTtlMs = ROOM_TTL_MS) {
    this.clock = clock;
    this.random = random;
    this.roomTtlMs = roomTtlMs;
    this.rooms = /* @__PURE__ */ new Map();
  }
  createRoom(input) {
    const code = this.allocateCode();
    const now = this.clock.now();
    const room = {
      code,
      createdAt: now,
      hostToken: this.random.token(),
      hostConnected: true,
      players: [],
      emptySince: null
    };
    this.rooms.set(code, room);
    return {
      state: this.toState(room),
      hostToken: room.hostToken,
      joinUrl: buildJoinUrl(input.joinBaseUrl, code)
    };
  }
  resumeHost(input) {
    const room = this.getRoomOrThrow(normalizeCode(input.code));
    if (room.hostToken !== input.hostToken) {
      throw new StoreError("FORBIDDEN", "Invalid host token");
    }
    room.hostConnected = true;
    this.refreshEmpty(room);
    return this.toState(room);
  }
  joinRoom(input) {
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
        playerId: existing.id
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
      connected: true
    };
    room.players.push(player);
    this.refreshEmpty(room);
    return {
      state: this.toState(room),
      playerToken: player.token,
      playerId: player.id
    };
  }
  pingHost() {
    return { sentAt: this.clock.now() };
  }
  disconnectPlayer(code, playerId) {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (player) player.connected = false;
    this.refreshEmpty(room);
  }
  disconnectHost(code) {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) return;
    room.hostConnected = false;
    this.refreshEmpty(room);
  }
  /** Removes rooms where host and every player have been gone past the TTL. */
  pruneExpiredRooms() {
    const now = this.clock.now();
    let removed = 0;
    for (const [code, room] of this.rooms) {
      if (!room.hostConnected && room.players.every((p) => !p.connected) && room.emptySince !== null && now - room.emptySince >= this.roomTtlMs) {
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }
  hasRoom(code) {
    return this.rooms.has(normalizeCode(code));
  }
  getState(code) {
    const room = this.rooms.get(normalizeCode(code));
    return room ? this.toState(room) : null;
  }
  allocateCode() {
    for (; ; ) {
      const code = generateRoomCode(() => this.random.byte());
      if (!this.rooms.has(code)) return code;
    }
  }
  uniqueName(room, base) {
    const taken = new Set(
      room.players.map((p) => p.name.toLowerCase())
    );
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }
  refreshEmpty(room) {
    const empty = !room.hostConnected && room.players.every((p) => !p.connected);
    if (empty && room.emptySince === null) {
      room.emptySince = this.clock.now();
    } else if (!empty) {
      room.emptySince = null;
    }
  }
  getRoomOrThrow(code) {
    const room = this.rooms.get(code);
    if (!room) throw new StoreError("NOT_FOUND", `Room ${code} not found`);
    return room;
  }
  toState(room) {
    return {
      code: room.code,
      phase: "LOBBY",
      createdAt: room.createdAt,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected
      }))
    };
  }
};
var StoreError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "StoreError";
  }
};

// apps/server/src/server.ts
var hostRoom = (code) => `host:${code}`;
var publicRoom = (code) => `room:${code}`;
function createRealtimeServer(options = {}) {
  const httpServer = createServer((request, response) => {
    if (request.url === "/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    response.writeHead(404).end();
  });
  const io = new SocketServer(httpServer, {
    cors: {
      origin: options.allowedOrigins?.length ? options.allowedOrigins : true,
      methods: ["GET", "POST"]
    }
  });
  const store = new RoomStore(
    { now: () => Date.now() },
    void 0,
    options.roomTtlMs
  );
  const identities = /* @__PURE__ */ new Map();
  const hostSockets = /* @__PURE__ */ new Map();
  const playerSockets = /* @__PURE__ */ new Map();
  const lastPingAt = /* @__PURE__ */ new Map();
  function broadcast(code) {
    const state = store.getState(code);
    if (state) io.to(publicRoom(code)).emit("roomState", state);
  }
  function unbind(socket) {
    const identity = identities.get(socket.id);
    if (!identity) return void 0;
    identities.delete(socket.id);
    if (identity.kind === "host") {
      const sockets = hostSockets.get(identity.code);
      sockets?.delete(socket.id);
      if (sockets?.size === 0) hostSockets.delete(identity.code);
      socket.leave(hostRoom(identity.code));
    } else {
      const sockets = playerSockets.get(identity.playerId);
      sockets?.delete(socket.id);
      if (sockets?.size === 0) playerSockets.delete(identity.playerId);
    }
    socket.leave(publicRoom(identity.code));
    return identity;
  }
  function bind(socket, identity) {
    unbind(socket);
    identities.set(socket.id, identity);
    socket.join(publicRoom(identity.code));
    if (identity.kind === "host") {
      const sockets = hostSockets.get(identity.code) ?? /* @__PURE__ */ new Set();
      sockets.add(socket.id);
      hostSockets.set(identity.code, sockets);
      socket.join(hostRoom(identity.code));
    } else {
      const sockets = playerSockets.get(identity.playerId) ?? /* @__PURE__ */ new Set();
      sockets.add(socket.id);
      playerSockets.set(identity.playerId, sockets);
    }
  }
  function fail(ack, error) {
    if (error instanceof StoreError) {
      ack?.({ ok: false, error: { code: error.code, message: error.message } });
      return;
    }
    ack?.({ ok: false, error: { code: "INTERNAL", message: "Unexpected server error" } });
  }
  io.on("connection", (socket) => {
    socket.on(
      "createRoom",
      (raw, ack) => {
        const parsed = createRoomInputSchema.safeParse(raw);
        if (!parsed.success) {
          ack?.({ ok: false, error: { code: "INVALID_INPUT", message: "Invalid room request" } });
          return;
        }
        try {
          const result = store.createRoom(parsed.data);
          bind(socket, { kind: "host", code: result.state.code });
          ack?.({ ok: true, data: result });
          broadcast(result.state.code);
        } catch (error) {
          fail(ack, error);
        }
      }
    );
    socket.on(
      "resumeHost",
      (raw, ack) => {
        const parsed = resumeHostInputSchema.safeParse(raw);
        if (!parsed.success) {
          ack?.({ ok: false, error: { code: "INVALID_INPUT", message: "Invalid host session" } });
          return;
        }
        try {
          const state = store.resumeHost(parsed.data);
          bind(socket, { kind: "host", code: state.code });
          const joinUrl = "";
          ack?.({ ok: true, data: { state, hostToken: parsed.data.hostToken, joinUrl } });
          broadcast(state.code);
        } catch (error) {
          fail(ack, error);
        }
      }
    );
    socket.on(
      "joinRoom",
      (raw, ack) => {
        const parsed = joinRoomInputSchema.safeParse(raw);
        if (!parsed.success) {
          ack?.({ ok: false, error: { code: "INVALID_INPUT", message: "Check the room code and name" } });
          return;
        }
        try {
          const result = store.joinRoom(parsed.data);
          bind(socket, { kind: "player", code: result.state.code, playerId: result.playerId });
          ack?.({ ok: true, data: result });
          broadcast(result.state.code);
        } catch (error) {
          fail(ack, error);
        }
      }
    );
    socket.on(
      "pingHost",
      (raw, ack) => {
        if (!pingHostInputSchema.safeParse(raw ?? {}).success) {
          ack?.({ ok: false, error: { code: "INVALID_INPUT", message: "Invalid ping" } });
          return;
        }
        const identity = identities.get(socket.id);
        if (!identity || identity.kind !== "player") {
          ack?.({ ok: false, error: { code: "FORBIDDEN", message: "Join a room first" } });
          return;
        }
        const now = Date.now();
        if (now - (lastPingAt.get(socket.id) ?? 0) < 500) {
          ack?.({ ok: false, error: { code: "RATE_LIMITED", message: "Wait a moment before ringing again" } });
          return;
        }
        lastPingAt.set(socket.id, now);
        const player = store.getState(identity.code)?.players.find((candidate) => candidate.id === identity.playerId);
        if (!player) {
          ack?.({ ok: false, error: { code: "NOT_FOUND", message: "Player not found" } });
          return;
        }
        const result = store.pingHost();
        io.to(hostRoom(identity.code)).emit("playerPinged", {
          playerId: player.id,
          playerName: player.name,
          sentAt: result.sentAt
        });
        ack?.({ ok: true, data: result });
      }
    );
    socket.on("disconnect", () => {
      lastPingAt.delete(socket.id);
      const identity = unbind(socket);
      if (!identity) return;
      if (identity.kind === "host") {
        const remaining = hostSockets.get(identity.code)?.size ?? 0;
        if (remaining === 0) store.disconnectHost(identity.code);
      } else {
        const remaining = playerSockets.get(identity.playerId)?.size ?? 0;
        if (remaining === 0) store.disconnectPlayer(identity.code, identity.playerId);
      }
      broadcast(identity.code);
    });
  });
  const sweepTimer = setInterval(() => store.pruneExpiredRooms(), 3e4);
  sweepTimer.unref();
  return {
    httpServer,
    io,
    store,
    listen: () => new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(options.port ?? 3001, "0.0.0.0", () => {
        const address = httpServer.address();
        resolve(typeof address === "object" && address ? address.port : options.port ?? 3001);
      });
    }),
    close: () => new Promise((resolve, reject) => {
      clearInterval(sweepTimer);
      io.close((error) => error ? reject(error) : resolve());
    })
  };
}

// apps/server/src/index.ts
var port = Number(process.env.PORT ?? 3001);
var allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()).filter(Boolean);
var server = createRealtimeServer({ port, allowedOrigins });
var listeningPort = await server.listen();
console.log(`[black-bell] realtime server listening on :${listeningPort}`);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
}
