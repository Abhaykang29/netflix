import { describe, expect, it } from "vitest";
import {
  MAX_PLAYERS,
  ROOM_TTL_MS,
  generateRoomCode,
} from "../../../packages/shared/src/index";
import { RoomStore, StoreError, type RandomSource } from "./room-store";

function makeDeps() {
  let t = 1_000_000;
  let byteSeq = 0;
  let tokenSeq = 0;
  const clock = { now: () => t };
  const random: RandomSource = {
    byte: () => byteSeq++ % 256,
    token: () => `tok-${tokenSeq++}`,
  };
  return {
    clock,
    random,
    advance(ms: number) {
      t += ms;
    },
  };
}

describe("generateRoomCode", () => {
  it("produces unambiguous 4-char codes", () => {
    const code = generateRoomCode(() => 3);
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);
  });
});

describe("RoomStore", () => {
  it("creates a room with join url and no tokens in state", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const res = store.createRoom({ joinBaseUrl: "https://bb.example/join/" });
    expect(res.joinUrl).toBe(`https://bb.example/join/${res.state.code}`);
    expect(res.state.phase).toBe("LOBBY");
    expect(JSON.stringify(res.state)).not.toContain("hostToken");
  });

  it("joins players, dedupes names case-insensitively", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const { state } = store.createRoom({ joinBaseUrl: "http://x" });
    const a = store.joinRoom({ code: state.code, name: "Ana" });
    const b = store.joinRoom({ code: state.code, name: "ana" });
    expect(b.state.players.map((p) => p.name)).toEqual(["Ana", "ana 2"]);
    expect(a.playerId).not.toBe(b.playerId);
  });

  it("rejects joins beyond max capacity", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const { state } = store.createRoom({ joinBaseUrl: "http://x" });
    for (let i = 0; i < MAX_PLAYERS; i++) {
      store.joinRoom({ code: state.code, name: `p${i}` });
    }
    expect(() => store.joinRoom({ code: state.code, name: "extra" })).toThrow(
      StoreError,
    );
  });

  it("reconnects a player by token preserving identity and order", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const { state } = store.createRoom({ joinBaseUrl: "http://x" });
    const a = store.joinRoom({ code: state.code, name: "Ana" });
    store.joinRoom({ code: state.code, name: "Bob" });
    store.disconnectPlayer(state.code, a.playerId);
    const again = store.joinRoom({
      code: state.code,
      playerToken: a.playerToken,
    });
    expect(again.playerId).toBe(a.playerId);
    expect(again.state.players.map((p) => p.name)).toEqual(["Ana", "Bob"]);
    expect(again.state.players[0].connected).toBe(true);
  });

  it("resumes host only with valid token", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const res = store.createRoom({ joinBaseUrl: "http://x" });
    store.disconnectHost(res.state.code);
    const state = store.resumeHost({
      code: res.state.code,
      hostToken: res.hostToken,
    });
    expect(state.code).toBe(res.state.code);
    expect(() =>
      store.resumeHost({ code: res.state.code, hostToken: "bad" }),
    ).toThrow(/Invalid host token/);
  });

  it("pings deterministically from the clock", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    expect(store.pingHost()).toEqual({ sentAt: 1_000_000 });
    d.advance(50);
    expect(store.pingHost().sentAt).toBe(1_000_050);
  });

  it("keeps rooms alive before TTL but prunes fully-empty rooms after", () => {
    const d = makeDeps();
    const store = new RoomStore(d.clock, d.random);
    const res = store.createRoom({ joinBaseUrl: "http://x" });
    const j = store.joinRoom({ code: res.state.code, name: "Ana" });
    store.disconnectPlayer(res.state.code, j.playerId);
    d.advance(ROOM_TTL_MS - 1);
    store.pruneExpiredRooms();
    expect(store.hasRoom(res.state.code)).toBe(true); // host still connected
    store.disconnectHost(res.state.code);
    d.advance(ROOM_TTL_MS - 1);
    store.pruneExpiredRooms();
    expect(store.hasRoom(res.state.code)).toBe(true); // timer restarted
    d.advance(1);
    store.pruneExpiredRooms();
    expect(store.hasRoom(res.state.code)).toBe(false);
  });
});
