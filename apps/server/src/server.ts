import { createServer, type Server as HttpServer } from "node:http";
import { Server as SocketServer, type Socket } from "socket.io";
import {
  createRoomInputSchema,
  joinRoomInputSchema,
  pingHostInputSchema,
  resumeHostInputSchema,
  type Ack,
  type CreateRoomResult,
  type JoinRoomResult,
  type PingResult,
} from "../../../packages/shared/src/index.js";
import { RoomStore, StoreError } from "./room-store.js";

export interface RealtimeServerOptions {
  port?: number;
  allowedOrigins?: string[];
  roomTtlMs?: number;
}

export interface RealtimeServer {
  httpServer: HttpServer;
  io: SocketServer;
  store: RoomStore;
  listen(): Promise<number>;
  close(): Promise<void>;
}

type Identity =
  | { kind: "host"; code: string }
  | { kind: "player"; code: string; playerId: string };

const hostRoom = (code: string) => `host:${code}`;
const publicRoom = (code: string) => `room:${code}`;

export function createRealtimeServer(
  options: RealtimeServerOptions = {},
): RealtimeServer {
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
      methods: ["GET", "POST"],
    },
  });
  const store = new RoomStore(
    { now: () => Date.now() },
    undefined,
    options.roomTtlMs,
  );
  const identities = new Map<string, Identity>();
  const hostSockets = new Map<string, Set<string>>();
  const playerSockets = new Map<string, Set<string>>();
  const lastPingAt = new Map<string, number>();

  function broadcast(code: string): void {
    const state = store.getState(code);
    if (state) io.to(publicRoom(code)).emit("roomState", state);
  }

  function unbind(socket: Socket): Identity | undefined {
    const identity = identities.get(socket.id);
    if (!identity) return undefined;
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

  function bind(socket: Socket, identity: Identity): void {
    unbind(socket);
    identities.set(socket.id, identity);
    socket.join(publicRoom(identity.code));
    if (identity.kind === "host") {
      const sockets = hostSockets.get(identity.code) ?? new Set<string>();
      sockets.add(socket.id);
      hostSockets.set(identity.code, sockets);
      socket.join(hostRoom(identity.code));
    } else {
      const sockets = playerSockets.get(identity.playerId) ?? new Set<string>();
      sockets.add(socket.id);
      playerSockets.set(identity.playerId, sockets);
    }
  }

  function fail<T>(ack: ((value: Ack<T>) => void) | undefined, error: unknown): void {
    if (error instanceof StoreError) {
      ack?.({ ok: false, error: { code: error.code, message: error.message } });
      return;
    }
    ack?.({ ok: false, error: { code: "INTERNAL", message: "Unexpected server error" } });
  }

  io.on("connection", (socket) => {
    socket.on(
      "createRoom",
      (raw: unknown, ack?: (value: Ack<CreateRoomResult>) => void) => {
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
      },
    );

    socket.on(
      "resumeHost",
      (raw: unknown, ack?: (value: Ack<CreateRoomResult>) => void) => {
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
      },
    );

    socket.on(
      "joinRoom",
      (raw: unknown, ack?: (value: Ack<JoinRoomResult>) => void) => {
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
      },
    );

    socket.on(
      "pingHost",
      (raw: unknown, ack?: (value: Ack<PingResult>) => void) => {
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
        const player = store
          .getState(identity.code)
          ?.players.find((candidate) => candidate.id === identity.playerId);
        if (!player) {
          ack?.({ ok: false, error: { code: "NOT_FOUND", message: "Player not found" } });
          return;
        }
        const result = store.pingHost();
        io.to(hostRoom(identity.code)).emit("playerPinged", {
          playerId: player.id,
          playerName: player.name,
          sentAt: result.sentAt,
        });
        ack?.({ ok: true, data: result });
      },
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

  const sweepTimer = setInterval(() => store.pruneExpiredRooms(), 30_000);
  sweepTimer.unref();

  return {
    httpServer,
    io,
    store,
    listen: () =>
      new Promise<number>((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(options.port ?? 3001, "0.0.0.0", () => {
          const address = httpServer.address();
          resolve(typeof address === "object" && address ? address.port : options.port ?? 3001);
        });
      }),
    close: () =>
      new Promise<void>((resolve, reject) => {
        clearInterval(sweepTimer);
        io.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
