import { afterEach, describe, expect, it } from "vitest";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import type {
  Ack,
  CreateRoomResult,
  JoinRoomResult,
  PingResult,
  RoomState,
} from "../../../packages/shared/src/index.js";
import { createRealtimeServer, type RealtimeServer } from "./server.js";

const clients: ClientSocket[] = [];
let runningServer: RealtimeServer | null = null;

function connect(port: number): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
    clients.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emitAck<T>(socket: ClientSocket, event: string, payload: unknown): Promise<Ack<T>> {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function nextEvent<T>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise((resolve) => socket.once(event, resolve));
}

afterEach(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  if (runningServer) await runningServer.close();
  runningServer = null;
});

describe("Socket.IO room flow", () => {
  it("creates, joins, pings with identity, and reconnects", async () => {
    runningServer = createRealtimeServer({ port: 0, allowedOrigins: ["*"] });
    const port = await runningServer.listen();
    const host = await connect(port);
    const created = await emitAck<CreateRoomResult>(host, "createRoom", {
      joinBaseUrl: "http://localhost:3000/join?code=",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.joinUrl).toBe(
      `http://localhost:3000/join?code=${created.data.state.code}`,
    );

    const first = await connect(port);
    const firstJoin = await emitAck<JoinRoomResult>(first, "joinRoom", {
      code: created.data.state.code,
      name: "Ana",
    });
    expect(firstJoin.ok).toBe(true);
    if (!firstJoin.ok) return;

    const second = await connect(port);
    const secondJoin = await emitAck<JoinRoomResult>(second, "joinRoom", {
      code: created.data.state.code,
      name: "ana",
    });
    expect(secondJoin.ok).toBe(true);
    if (!secondJoin.ok) return;
    expect(secondJoin.data.state.players.map((player) => player.name)).toEqual(["Ana", "ana 2"]);

    const pingEvent = nextEvent<{ playerId: string; playerName: string; sentAt: number }>(
      host,
      "playerPinged",
    );
    const pingAck = await emitAck<PingResult>(first, "pingHost", {});
    expect(pingAck.ok).toBe(true);
    const ping = await pingEvent;
    expect(ping).toMatchObject({ playerId: firstJoin.data.playerId, playerName: "Ana" });

    const offlineEvent = nextEvent<RoomState>(host, "roomState");
    first.disconnect();
    const offline = await offlineEvent;
    expect(offline.players.find((player) => player.id === firstJoin.data.playerId)?.connected).toBe(false);

    const reconnected = await connect(port);
    const rejoin = await emitAck<JoinRoomResult>(reconnected, "joinRoom", {
      code: created.data.state.code,
      playerToken: firstJoin.data.playerToken,
    });
    expect(rejoin.ok).toBe(true);
    if (rejoin.ok) expect(rejoin.data.playerId).toBe(firstJoin.data.playerId);

    const invalid = await emitAck<never>(second, "joinRoom", { code: "X" });
    expect(invalid).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  });
});
