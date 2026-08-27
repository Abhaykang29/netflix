import { CLUES, MAX_PLAYERS, ROLES, SUSPECTS, applyTimeout, reduceGame, type GameAction, type GameRoomView, type GameState, type SuspectId } from "../../packages/shared/src";
import { createRoomsSql, createUpdatedIndexSql } from "../../db/schema";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

interface D1Result<T = unknown> { results?: T[]; meta?: { changes?: number }; success?: boolean }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
}
export interface D1Like {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}

interface StoredRoom {
  hostTokenHash: string;
  playerTokenHashes: Record<string, string>;
  game: GameState;
  actionIds: string[];
}

interface RoomRow { revision: number; state_json: string; updated_at: number }

export class ApiGameError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

let schemaReady = false;
export async function ensureSchema(db: D1Like): Promise<void> {
  if (schemaReady) return;
  await db.batch([db.prepare(createRoomsSql), db.prepare(createUpdatedIndexSql)]);
  schemaReady = true;
}

function bytesToken(length = 24): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function roomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (value) => ALPHABET[value % ALPHABET.length]).join("");
}

function serialize(room: StoredRoom): string { return JSON.stringify(room); }
function parse(row: RoomRow): StoredRoom {
  const room = JSON.parse(row.state_json) as StoredRoom;
  room.game.revision = row.revision;
  return room;
}

async function readRow(db: D1Like, code: string): Promise<RoomRow | null> {
  return db.prepare("SELECT revision, state_json, updated_at FROM game_rooms WHERE code = ?").bind(code).first<RoomRow>();
}

export async function createMultiplayerRoom(db: D1Like, now = Date.now()): Promise<{ code: string; hostToken: string; view: GameRoomView }> {
  await ensureSchema(db);
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = roomCode();
    const hostToken = bytesToken();
    const room: StoredRoom = {
      hostTokenHash: await hashToken(hostToken), playerTokenHashes: {}, actionIds: [],
      game: {
        episodeId: "case-01", mode: "multiplayer", phase: "LOBBY", revision: 0, createdAt: now, startedAt: null, deadlineAt: null,
        players: [], visitedLocations: [], currentLocation: null, discoveredClues: [], puzzleInput: [], puzzleSolved: false,
        puzzleMistakes: 0, askedQuestions: [], votes: {}, discussionEndsAt: null, accusation: null, revealed: false, replaySeed: now % 997,
      },
    };
    const result = await db.prepare("INSERT OR IGNORE INTO game_rooms (code, revision, state_json, updated_at) VALUES (?, 0, ?, ?)").bind(code, serialize(room), now).run();
    if ((result.meta?.changes ?? 0) > 0) return { code, hostToken, view: toView(room, "host") };
  }
  throw new ApiGameError("ROOM_CODE_FAILURE", "The academy could not open a room. Try again.", 503);
}

async function loadActive(db: D1Like, code: string, now: number): Promise<{ room: StoredRoom; revision: number }> {
  const normalized = code.trim().toUpperCase();
  const row = await readRow(db, normalized);
  if (!row) throw new ApiGameError("ROOM_NOT_FOUND", "That room code does not open any door.", 404);
  if (now - row.updated_at > ROOM_TTL_MS) {
    await db.prepare("DELETE FROM game_rooms WHERE code = ?").bind(normalized).run();
    throw new ApiGameError("ROOM_EXPIRED", "That investigation has gone cold.", 410);
  }
  const room = parse(row);
  const timed = applyTimeout(room.game, now);
  room.game = timed;
  return { room, revision: row.revision };
}

async function saveCas(db: D1Like, code: string, room: StoredRoom, expected: number, now: number): Promise<boolean> {
  const nextRevision = expected + 1;
  room.game.revision = nextRevision;
  const result = await db.prepare("UPDATE game_rooms SET revision = ?, state_json = ?, updated_at = ? WHERE code = ? AND revision = ?")
    .bind(nextRevision, serialize(room), now, code, expected).run();
  return (result.meta?.changes ?? 0) === 1;
}

export async function joinMultiplayerRoom(db: D1Like, code: string, rawName: string, now = Date.now()): Promise<{ playerToken: string; playerId: string; view: GameRoomView }> {
  await ensureSchema(db);
  const normalized = code.trim().toUpperCase();
  const name = rawName.trim().slice(0, 24);
  if (!name) throw new ApiGameError("INVALID_NAME", "Write a name on your investigator card.");
  for (let attempt = 0; attempt < 4; attempt++) {
    const { room, revision } = await loadActive(db, normalized, now);
    if (room.game.phase !== "LOBBY") throw new ApiGameError("GAME_STARTED", "This case is already underway.", 409);
    if (room.game.players.length >= MAX_PLAYERS) throw new ApiGameError("ROOM_FULL", "Every investigator seat is taken.", 409);
    if (room.game.players.some((player) => player.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw new ApiGameError("DUPLICATE_NAME", "That name is already on a dossier.", 409);
    const playerId = crypto.randomUUID();
    const playerToken = bytesToken();
    const role = ROLES[room.game.players.length % ROLES.length];
    room.playerTokenHashes[playerId] = await hashToken(playerToken);
    room.game.players.push({ id: playerId, name, roleId: role.id, connected: true, ready: false });
    if (await saveCas(db, normalized, room, revision, now)) return { playerToken, playerId, view: toView(room, "player", playerId) };
  }
  throw new ApiGameError("ROOM_BUSY", "The room changed while you entered. Try once more.", 409);
}

async function authorize(room: StoredRoom, kind: "host" | "player", token: string, playerId?: string): Promise<void> {
  const hash = await hashToken(token);
  if (kind === "host") {
    if (hash !== room.hostTokenHash) throw new ApiGameError("FORBIDDEN", "The host seal is invalid.", 403);
  } else if (!playerId || room.playerTokenHashes[playerId] !== hash) {
    throw new ApiGameError("FORBIDDEN", "That investigator seat could not be recovered.", 403);
  }
}

export async function getRoomView(db: D1Like, code: string, kind: "host" | "player", token: string, playerId?: string, now = Date.now()): Promise<GameRoomView> {
  await ensureSchema(db);
  const normalized = code.trim().toUpperCase();
  const { room, revision } = await loadActive(db, normalized, now);
  await authorize(room, kind, token, playerId);
  if (room.game.revision !== revision) await saveCas(db, normalized, room, revision, now);
  return toView(room, kind, playerId);
}

const PLAYER_ACTIONS = new Set<GameAction["type"]>(["READY", "SET_PUZZLE_INPUT", "SUBMIT_PUZZLE", "CAST_VOTE"]);
export async function actOnRoom(db: D1Like, input: { code: string; kind: "host" | "player"; token: string; playerId?: string; actionId: string; action: GameAction }, now = Date.now()): Promise<GameRoomView> {
  await ensureSchema(db);
  const code = input.code.trim().toUpperCase();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { room, revision } = await loadActive(db, code, now);
    await authorize(room, input.kind, input.token, input.playerId);
    if (room.actionIds.includes(input.actionId)) return toView(room, input.kind, input.playerId);
    if (input.kind === "player" && !PLAYER_ACTIONS.has(input.action.type)) throw new ApiGameError("FORBIDDEN_ACTION", "Only the host can move the shared investigation.", 403);
    if (input.kind === "host" && input.action.type === "START_GAME" && room.game.players.filter((p) => p.connected).length < 2) throw new ApiGameError("MORE_PLAYERS", "Two investigators are required to begin.", 409);
    if (input.kind === "host" && input.action.type === "ADVANCE" && room.game.phase === "ROLE_REVEAL" && room.game.players.some((p) => p.connected && !p.ready)) throw new ApiGameError("NOT_READY", "Wait for every investigator to seal their role.", 409);
    if (input.kind === "player" && input.action.type === "READY") input.action.playerId = input.playerId!;
    if (input.kind === "player" && input.action.type === "CAST_VOTE") input.action.playerId = input.playerId!;
    room.game = reduceGame(room.game, input.action, now);
    room.actionIds = [...room.actionIds.slice(-63), input.actionId];
    if (await saveCas(db, code, room, revision, now)) return toView(room, input.kind, input.playerId);
  }
  throw new ApiGameError("REVISION_CONFLICT", "Someone else moved first. The room is catching up.", 409);
}

function toView(room: StoredRoom, kind: "host" | "player", playerId?: string): GameRoomView {
  const game = room.game;
  const voteCounts: Partial<Record<SuspectId, number>> = {};
  const votesComplete = game.players.length > 0 && game.players.every((player) => Boolean(game.votes[player.id]));
  if (votesComplete || ["DISCUSSION", "FINAL_ACCUSATION", "REVEAL", "RESULTS"].includes(game.phase)) {
    Object.values(game.votes).forEach((vote) => { voteCounts[vote] = (voteCounts[vote] ?? 0) + 1; });
  }
  const { players, votes: _votes, ...rest } = game;
  void _votes;
  const view: GameRoomView = { game: { ...rest, players: players.map(({ id, name, connected, ready }) => ({ id, name, connected, ready })), voteCounts, votesComplete } };
  if (kind === "player" && playerId) {
    const player = players.find((candidate) => candidate.id === playerId);
    if (player) {
      const role = ROLES.find((candidate) => candidate.id === player.roleId)!;
      const clue = game.discoveredClues.length ? CLUES[game.discoveredClues.at(-1)!] : undefined;
      let clueTitle = clue?.title;
      let clueText = clue?.roleNotes[role.id] ?? clue?.shared;
      if (game.phase === "INTERROGATION" && game.askedQuestions.length) {
        const [suspectId, questionId] = game.askedQuestions.at(-1)!.split(":");
        const question = SUSPECTS.find((suspect) => suspect.id === suspectId)?.questions.find((item) => item.id === questionId);
        if (question) { clueTitle = "Private observation"; clueText = question.roleNotes[role.id] ?? "Nothing in that answer belongs to your specialty."; }
      }
      view.private = { playerId, roleId: role.id, roleName: role.name, roleFlavor: role.flavor, clueTitle, clueText };
    }
  }
  return view;
}
