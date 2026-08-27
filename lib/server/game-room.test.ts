import { describe, expect, it } from "vitest";
import { actOnRoom, ApiGameError, createMultiplayerRoom, getRoomView, joinMultiplayerRoom, type D1Like, type D1Statement } from "./game-room";

interface Row { revision: number; state_json: string; updated_at: number }

class FakeStatement implements D1Statement {
  private values: unknown[] = [];
  constructor(private db: FakeD1, private query: string) {}
  bind(...values: unknown[]) { this.values = values; return this; }
  async first<T>() {
    if (!this.query.startsWith("SELECT")) return null;
    const row = this.db.rows.get(String(this.values[0]));
    return (row ? { ...row } : null) as T | null;
  }
  async run() {
    if (this.query.startsWith("CREATE")) return { meta: { changes: 0 } };
    if (this.query.startsWith("INSERT")) {
      const [code, json, updated] = this.values as [string, string, number];
      if (this.db.rows.has(code)) return { meta: { changes: 0 } };
      this.db.rows.set(code, { revision: 0, state_json: json, updated_at: updated });
      return { meta: { changes: 1 } };
    }
    if (this.query.startsWith("UPDATE")) {
      const [revision, json, updated, code, expected] = this.values as [number, string, number, string, number];
      const row = this.db.rows.get(code);
      if (!row || row.revision !== expected) return { meta: { changes: 0 } };
      this.db.rows.set(code, { revision, state_json: json, updated_at: updated });
      return { meta: { changes: 1 } };
    }
    if (this.query.startsWith("DELETE")) return { meta: { changes: this.db.rows.delete(String(this.values[0])) ? 1 : 0 } };
    return { meta: { changes: 0 } };
  }
}

class FakeD1 implements D1Like {
  rows = new Map<string, Row>();
  prepare(query: string) { return new FakeStatement(this, query); }
  async batch(statements: D1Statement[]) { return Promise.all(statements.map((statement) => statement.run())); }
}

describe("authoritative multiplayer room", () => {
  it("creates, joins, rejects duplicates, assigns private roles, and resumes", async () => {
    const db = new FakeD1();
    const host = await createMultiplayerRoom(db, 1_000);
    expect(host.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    const ada = await joinMultiplayerRoom(db, host.code, "Ada", 1_100);
    const basil = await joinMultiplayerRoom(db, host.code, "Basil", 1_200);
    expect(ada.view.private?.roleId).toBe("investigator");
    expect(basil.view.private?.roleId).toBe("tracker");
    await expect(joinMultiplayerRoom(db, host.code, "ada", 1_300)).rejects.toMatchObject({ code: "DUPLICATE_NAME" });
    const resumed = await getRoomView(db, host.code, "player", ada.playerToken, ada.playerId, 1_400);
    expect(resumed.private?.playerId).toBe(ada.playerId);
  });

  it("enforces host/player authority, readiness, and private vote release", async () => {
    const db = new FakeD1();
    const host = await createMultiplayerRoom(db, 1_000);
    const ada = await joinMultiplayerRoom(db, host.code, "Ada", 1_100);
    const basil = await joinMultiplayerRoom(db, host.code, "Basil", 1_200);
    const hostInput = { code: host.code, kind: "host" as const, token: host.hostToken };
    await actOnRoom(db, { ...hostInput, actionId: "host-start", action: { type: "START_GAME" } }, 1_300);
    await expect(actOnRoom(db, { ...hostInput, actionId: "too-soon-x", action: { type: "ADVANCE" } }, 1_400)).rejects.toMatchObject({ code: "NOT_READY" });
    await actOnRoom(db, { code: host.code, kind: "player", token: ada.playerToken, playerId: ada.playerId, actionId: "ada-ready", action: { type: "READY", playerId: "ignored" } }, 1_500);
    await actOnRoom(db, { code: host.code, kind: "player", token: basil.playerToken, playerId: basil.playerId, actionId: "basil-ready", action: { type: "READY", playerId: "ignored" } }, 1_600);
    const prologue = await actOnRoom(db, { ...hostInput, actionId: "host-next", action: { type: "ADVANCE" } }, 1_700);
    expect(prologue.game.phase).toBe("PROLOGUE");
    await expect(actOnRoom(db, { code: host.code, kind: "player", token: ada.playerToken, playerId: ada.playerId, actionId: "player-cheat", action: { type: "FINAL_ACCUSE", suspectId: "mara" } }, 1_800)).rejects.toBeInstanceOf(ApiGameError);
  });

  it("is idempotent for repeated action IDs", async () => {
    const db = new FakeD1();
    const host = await createMultiplayerRoom(db, 1_000);
    await joinMultiplayerRoom(db, host.code, "Ada", 1_100);
    await joinMultiplayerRoom(db, host.code, "Basil", 1_200);
    const input = { code: host.code, kind: "host" as const, token: host.hostToken, actionId: "same-action", action: { type: "START_GAME" } as const };
    const first = await actOnRoom(db, input, 1_300);
    const second = await actOnRoom(db, input, 1_400);
    expect(second.game.revision).toBe(first.game.revision);
  });

  it("rejects unknown rooms and invalid recovery tokens", async () => {
    const db = new FakeD1();
    await expect(joinMultiplayerRoom(db, "ZZZZ", "Ada", 1_000)).rejects.toMatchObject({ code: "ROOM_NOT_FOUND" });
    const host = await createMultiplayerRoom(db, 1_100);
    const ada = await joinMultiplayerRoom(db, host.code, "Ada", 1_200);
    await expect(getRoomView(db, host.code, "player", "0".repeat(48), ada.playerId, 1_300)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("caps a room at eight investigators and rejects late joins", async () => {
    const db = new FakeD1();
    const fullHost = await createMultiplayerRoom(db, 1_000);
    for (let index = 0; index < 8; index++) await joinMultiplayerRoom(db, fullHost.code, `Player ${index + 1}`, 1_100 + index);
    await expect(joinMultiplayerRoom(db, fullHost.code, "Player 9", 1_200)).rejects.toMatchObject({ code: "ROOM_FULL" });

    const startedHost = await createMultiplayerRoom(db, 2_000);
    await joinMultiplayerRoom(db, startedHost.code, "Ada", 2_100);
    await joinMultiplayerRoom(db, startedHost.code, "Basil", 2_200);
    await actOnRoom(db, { code: startedHost.code, kind: "host", token: startedHost.hostToken, actionId: "begin-case", action: { type: "START_GAME" } }, 2_300);
    await expect(joinMultiplayerRoom(db, startedHost.code, "Curie", 2_400)).rejects.toMatchObject({ code: "GAME_STARTED" });
  });
});
