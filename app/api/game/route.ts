import { env } from "cloudflare:workers";
import { z } from "zod";
import { actOnRoom, ApiGameError, createMultiplayerRoom, getRoomView, joinMultiplayerRoom, type D1Like } from "@/lib/server/game-room";
import { CLUES, LOCATIONS, SUSPECTS, type GameAction } from "@/packages/shared/src";

export const dynamic = "force-dynamic";

const base = z.object({ op: z.enum(["create", "join", "state", "action"]) });
const locationId = z.enum(LOCATIONS.map((location) => location.id) as ["library", "greenhouse", "society"]);
const suspectId = z.enum(SUSPECTS.map((suspect) => suspect.id) as ["mara", "elias", "inez"]);
const symbolId = z.enum(["moon", "bell", "thorn", "eye"]);
const clueId = z.string().refine((value) => Object.hasOwn(CLUES, value));
const actionSchema: z.ZodType<GameAction> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("START_GAME") }),
  z.object({ type: z.literal("READY"), playerId: z.string().min(1).max(64) }),
  z.object({ type: z.literal("ADVANCE") }),
  z.object({ type: z.literal("SELECT_LOCATION"), locationId }),
  z.object({ type: z.literal("DISCOVER_CLUE"), clueId }),
  z.object({ type: z.literal("LEAVE_LOCATION") }),
  z.object({ type: z.literal("SET_PUZZLE_INPUT"), symbols: z.array(symbolId).max(4) }),
  z.object({ type: z.literal("SUBMIT_PUZZLE") }),
  z.object({ type: z.literal("ASK_QUESTION"), suspectId, questionId: z.string().min(1).max(40) }),
  z.object({ type: z.literal("BEGIN_EVIDENCE") }),
  z.object({ type: z.literal("BEGIN_VOTE") }),
  z.object({ type: z.literal("CAST_VOTE"), playerId: z.string().min(1).max(64), suspectId }),
  z.object({ type: z.literal("BEGIN_DISCUSSION") }),
  z.object({ type: z.literal("BEGIN_FINAL_ACCUSATION") }),
  z.object({ type: z.literal("FINAL_ACCUSE"), suspectId }),
  z.object({ type: z.literal("SHOW_RESULTS") }),
]);

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}

export async function GET(): Promise<Response> {
  return json({ ok: true, service: "black-bell-room", transport: "authoritative-http" });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = await request.json();
    const { op } = base.parse(raw);
    const db = (env as unknown as { DB: D1Like }).DB;
    if (!db) throw new ApiGameError("DATABASE_UNAVAILABLE", "The investigation archive is temporarily sealed.", 503);
    if (op === "create") {
      const result = await createMultiplayerRoom(db);
      return json({ ok: true, ...result });
    }
    if (op === "join") {
      const input = z.object({ code: z.string().length(4), name: z.string().min(1).max(24) }).parse(raw);
      const result = await joinMultiplayerRoom(db, input.code, input.name);
      return json({ ok: true, ...result });
    }
    if (op === "state") {
      const input = z.object({ code: z.string().length(4), kind: z.enum(["host", "player"]), token: z.string().min(16), playerId: z.string().optional() }).parse(raw);
      const view = await getRoomView(db, input.code, input.kind, input.token, input.playerId);
      return json({ ok: true, view });
    }
    const input = z.object({ code: z.string().length(4), kind: z.enum(["host", "player"]), token: z.string().min(16), playerId: z.string().optional(), actionId: z.string().min(8).max(100), action: actionSchema }).parse(raw);
    const view = await actOnRoom(db, input);
    return json({ ok: true, view });
  } catch (error) {
    if (error instanceof ApiGameError) return json({ ok: false, error: { code: error.code, message: error.message } }, error.status);
    if (error instanceof z.ZodError) return json({ ok: false, error: { code: "INVALID_REQUEST", message: "The academy could not read that request." } }, 400);
    return json({ ok: false, error: { code: "INTERNAL", message: "The investigation archive failed to answer." } }, 500);
  }
}
