import { CULPRIT, LOCATIONS, PUZZLE_SEQUENCE, ROLES, SUSPECTS, type LocationId, type RoleId, type SuspectId, type SymbolId } from "./case-01";

export type GamePhase =
  | "LOBBY" | "ROLE_REVEAL" | "PROLOGUE" | "INCIDENT" | "LOCATION_SELECTION"
  | "INVESTIGATION" | "PUZZLE" | "INTERROGATION" | "EVIDENCE_REVIEW"
  | "PRIVATE_VOTE" | "DISCUSSION" | "FINAL_ACCUSATION" | "REVEAL" | "RESULTS";

export interface GamePlayer {
  id: string;
  name: string;
  roleId: RoleId;
  connected: boolean;
  ready: boolean;
}

export interface GameState {
  episodeId: "case-01";
  mode: "solo" | "multiplayer";
  phase: GamePhase;
  revision: number;
  createdAt: number;
  startedAt: number | null;
  deadlineAt: number | null;
  players: GamePlayer[];
  visitedLocations: LocationId[];
  currentLocation: LocationId | null;
  discoveredClues: string[];
  puzzleInput: SymbolId[];
  puzzleSolved: boolean;
  puzzleMistakes: number;
  askedQuestions: string[];
  votes: Record<string, SuspectId>;
  discussionEndsAt: number | null;
  accusation: SuspectId | null;
  revealed: boolean;
  replaySeed: number;
}

export type GameAction =
  | { type: "START_GAME" }
  | { type: "READY"; playerId: string }
  | { type: "ADVANCE" }
  | { type: "SELECT_LOCATION"; locationId: LocationId }
  | { type: "DISCOVER_CLUE"; clueId: string }
  | { type: "LEAVE_LOCATION" }
  | { type: "SET_PUZZLE_INPUT"; symbols: SymbolId[] }
  | { type: "SUBMIT_PUZZLE" }
  | { type: "ASK_QUESTION"; suspectId: SuspectId; questionId: string }
  | { type: "BEGIN_EVIDENCE" }
  | { type: "BEGIN_VOTE" }
  | { type: "CAST_VOTE"; playerId: string; suspectId: SuspectId }
  | { type: "BEGIN_DISCUSSION" }
  | { type: "BEGIN_FINAL_ACCUSATION" }
  | { type: "FINAL_ACCUSE"; suspectId: SuspectId }
  | { type: "SHOW_RESULTS" };

export class GameRuleError extends Error {}

export function createGameState(mode: GameState["mode"], playerNames: string[], now = Date.now(), replaySeed = now % 997): GameState {
  const names = mode === "solo" ? [playerNames[0] || "Investigator"] : playerNames;
  return {
    episodeId: "case-01", mode, phase: "LOBBY", revision: 0, createdAt: now, startedAt: null, deadlineAt: null,
    players: names.map((name, index) => ({ id: mode === "solo" ? "solo" : `player-${index + 1}`, name, roleId: ROLES[index % ROLES.length].id, connected: true, ready: false })),
    visitedLocations: [], currentLocation: null, discoveredClues: [], puzzleInput: [], puzzleSolved: false,
    puzzleMistakes: 0, askedQuestions: [], votes: {}, discussionEndsAt: null, accusation: null, revealed: false, replaySeed,
  };
}

export function progressFor(state: GameState): number {
  const order: GamePhase[] = ["LOBBY", "ROLE_REVEAL", "PROLOGUE", "INCIDENT", "LOCATION_SELECTION", "INVESTIGATION", "PUZZLE", "INTERROGATION", "EVIDENCE_REVIEW", "PRIVATE_VOTE", "DISCUSSION", "FINAL_ACCUSATION", "REVEAL", "RESULTS"];
  return Math.round((order.indexOf(state.phase) / (order.length - 1)) * 100);
}

export function isCorrectAccusation(state: GameState): boolean {
  return state.accusation === CULPRIT;
}

export function calculateScore(state: GameState): { score: number; rank: string; optionalMissed: number } {
  const available = LOCATIONS.flatMap((location) => location.hotspots.map((hotspot) => hotspot.clueId));
  const optionalMissed = available.filter((id) => !state.discoveredClues.includes(id)).length;
  const accuracy = isCorrectAccusation(state) ? 350 : 0;
  const clueScore = Math.min(420, state.discoveredClues.length * 35);
  const puzzleScore = state.puzzleSolved ? Math.max(80, 180 - state.puzzleMistakes * 25) : 0;
  const score = accuracy + clueScore + puzzleScore;
  const rank = score >= 850 ? "MASTER OF DEDUCTION" : score >= 650 ? "DETECTIVE" : score >= 430 ? "INVESTIGATOR" : "NOVICE";
  return { score, rank, optionalMissed };
}

function nextRevision(state: GameState): GameState {
  return { ...state, revision: state.revision + 1 };
}

export function applyTimeout(state: GameState, now = Date.now()): GameState {
  if (!state.deadlineAt || now < state.deadlineAt) return state;
  if (["LOCATION_SELECTION", "INVESTIGATION", "PUZZLE", "INTERROGATION"].includes(state.phase)) {
    return nextRevision({ ...state, phase: "EVIDENCE_REVIEW", currentLocation: null, deadlineAt: null });
  }
  if (state.phase === "DISCUSSION" && state.discussionEndsAt && now >= state.discussionEndsAt) {
    return nextRevision({ ...state, phase: "FINAL_ACCUSATION", discussionEndsAt: null });
  }
  return state;
}

export function reduceGame(input: GameState, action: GameAction, now = Date.now()): GameState {
  const state = applyTimeout(input, now);
  let next: GameState;
  switch (action.type) {
    case "START_GAME":
      if (state.phase !== "LOBBY") throw new GameRuleError("The case has already begun.");
      next = { ...state, phase: "ROLE_REVEAL", startedAt: now };
      break;
    case "READY":
      if (state.phase !== "ROLE_REVEAL") throw new GameRuleError("Roles are not being revealed.");
      next = { ...state, players: state.players.map((player) => player.id === action.playerId ? { ...player, ready: true } : player) };
      break;
    case "ADVANCE": {
      const transitions: Partial<Record<GamePhase, GamePhase>> = { ROLE_REVEAL: "PROLOGUE", PROLOGUE: "INCIDENT", INCIDENT: "LOCATION_SELECTION", REVEAL: "RESULTS" };
      const phase = transitions[state.phase];
      if (!phase) throw new GameRuleError("The story cannot advance from here.");
      next = { ...state, phase, deadlineAt: phase === "LOCATION_SELECTION" ? now + 9 * 60_000 : state.deadlineAt };
      break;
    }
    case "SELECT_LOCATION":
      if (state.phase !== "LOCATION_SELECTION") throw new GameRuleError("Choose a location from the map.");
      if (!LOCATIONS.some((location) => location.id === action.locationId)) throw new GameRuleError("That location is not on the academy map.");
      if (state.visitedLocations.includes(action.locationId)) throw new GameRuleError("That location is already complete.");
      next = { ...state, phase: "INVESTIGATION", currentLocation: action.locationId };
      break;
    case "DISCOVER_CLUE":
      if (state.phase !== "INVESTIGATION") throw new GameRuleError("There is nothing to inspect right now.");
      if (!LOCATIONS.find((location) => location.id === state.currentLocation)?.hotspots.some((hotspot) => hotspot.clueId === action.clueId)) throw new GameRuleError("That evidence is not in this room.");
      next = { ...state, discoveredClues: state.discoveredClues.includes(action.clueId) ? state.discoveredClues : [...state.discoveredClues, action.clueId] };
      break;
    case "LEAVE_LOCATION": {
      if (state.phase !== "INVESTIGATION" || !state.currentLocation) throw new GameRuleError("You are not investigating a location.");
      const location = LOCATIONS.find((candidate) => candidate.id === state.currentLocation)!;
      const foundHere = location.hotspots.filter((spot) => state.discoveredClues.includes(spot.clueId)).length;
      if (foundHere < 2) throw new GameRuleError("Find at least two pieces of evidence before leaving.");
      const visitedLocations = [...state.visitedLocations, state.currentLocation];
      next = { ...state, visitedLocations, currentLocation: null, phase: visitedLocations.length === LOCATIONS.length ? "PUZZLE" : "LOCATION_SELECTION" };
      break;
    }
    case "SET_PUZZLE_INPUT":
      if (state.phase !== "PUZZLE") throw new GameRuleError("The cabinet is not available.");
      if (action.symbols.some((symbol) => !PUZZLE_SEQUENCE.includes(symbol))) throw new GameRuleError("That symbol is not on the cabinet.");
      next = { ...state, puzzleInput: action.symbols.slice(0, 4) };
      break;
    case "SUBMIT_PUZZLE": {
      if (state.phase !== "PUZZLE") throw new GameRuleError("The cabinet is not available.");
      const correct = PUZZLE_SEQUENCE.every((symbol, index) => state.puzzleInput[index] === symbol);
      next = correct
        ? { ...state, puzzleSolved: true, phase: "INTERROGATION", puzzleInput: [], discoveredClues: state.discoveredClues.includes("diagram") ? state.discoveredClues : [...state.discoveredClues, "diagram"] }
        : { ...state, puzzleMistakes: state.puzzleMistakes + 1, puzzleInput: [], deadlineAt: state.deadlineAt ? state.deadlineAt - 15_000 : null };
      break;
    }
    case "ASK_QUESTION": {
      if (state.phase !== "INTERROGATION") throw new GameRuleError("Interrogation has not begun.");
      if (!SUSPECTS.find((suspect) => suspect.id === action.suspectId)?.questions.some((question) => question.id === action.questionId)) throw new GameRuleError("That question is not in the interview dossier.");
      const key = `${action.suspectId}:${action.questionId}`;
      next = { ...state, askedQuestions: state.askedQuestions.includes(key) ? state.askedQuestions : [...state.askedQuestions, key] };
      break;
    }
    case "BEGIN_EVIDENCE":
      if (state.phase !== "INTERROGATION") throw new GameRuleError("Finish investigating first.");
      if (state.askedQuestions.length < 3) throw new GameRuleError("Question the suspects at least three times.");
      next = { ...state, phase: "EVIDENCE_REVIEW", deadlineAt: null };
      break;
    case "BEGIN_VOTE":
      if (state.phase !== "EVIDENCE_REVIEW") throw new GameRuleError("Review the evidence first.");
      next = { ...state, phase: "PRIVATE_VOTE" };
      break;
    case "CAST_VOTE":
      if (state.phase !== "PRIVATE_VOTE") throw new GameRuleError("Voting is not open.");
      next = { ...state, votes: { ...state.votes, [action.playerId]: action.suspectId } };
      break;
    case "BEGIN_DISCUSSION":
      if (state.phase !== "PRIVATE_VOTE") throw new GameRuleError("Voting is not open.");
      next = { ...state, phase: "DISCUSSION", discussionEndsAt: now + 30_000 };
      break;
    case "BEGIN_FINAL_ACCUSATION":
      if (state.phase !== "DISCUSSION") throw new GameRuleError("Discussion has not begun.");
      next = { ...state, phase: "FINAL_ACCUSATION", discussionEndsAt: null };
      break;
    case "FINAL_ACCUSE":
      if (state.phase !== "FINAL_ACCUSATION") throw new GameRuleError("It is not time for the final accusation.");
      next = { ...state, phase: "REVEAL", accusation: action.suspectId, revealed: true };
      break;
    case "SHOW_RESULTS":
      if (state.phase !== "REVEAL") throw new GameRuleError("The truth has not been revealed.");
      next = { ...state, phase: "RESULTS" };
      break;
    default:
      throw new GameRuleError("Unknown action.");
  }
  return nextRevision(next);
}
