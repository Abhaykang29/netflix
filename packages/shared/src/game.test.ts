import { describe, expect, it } from "vitest";
import { CLUES, CULPRIT, LOCATIONS, PUZZLE_SEQUENCE, SUSPECTS, applyTimeout, calculateScore, createGameState, reduceGame, type GameState } from "./index";

describe("Case 01 game reducer", () => {
  it("assigns configurable roles and starts with explicit phases", () => {
    let game = createGameState("solo", ["Ada"], 1_000);
    expect(game.phase).toBe("LOBBY");
    expect(game.players[0].roleId).toBe("investigator");
    game = reduceGame(game, { type: "START_GAME" }, 2_000);
    game = reduceGame(game, { type: "READY", playerId: "solo" }, 2_100);
    game = reduceGame(game, { type: "ADVANCE" }, 2_200);
    expect(game.phase).toBe("PROLOGUE");
  });

  it("requires meaningful inspection at all three locations", () => {
    let game = createGameState("solo", ["Ada"], 1_000);
    game = reduceGame(game, { type: "START_GAME" }, 1_100);
    game = reduceGame(game, { type: "ADVANCE" }, 1_200);
    game = reduceGame(game, { type: "ADVANCE" }, 1_300);
    game = reduceGame(game, { type: "ADVANCE" }, 1_400);
    for (const location of LOCATIONS) {
      game = reduceGame(game, { type: "SELECT_LOCATION", locationId: location.id }, 2_000);
      expect(() => reduceGame(game, { type: "LEAVE_LOCATION" }, 2_100)).toThrow(/two pieces/i);
      for (const spot of location.hotspots.slice(0, 2)) game = reduceGame(game, { type: "DISCOVER_CLUE", clueId: spot.clueId }, 2_200);
      game = reduceGame(game, { type: "LEAVE_LOCATION" }, 2_300);
    }
    expect(game.phase).toBe("PUZZLE");
    expect(game.visitedLocations).toHaveLength(3);
  });

  it("applies a fair puzzle penalty and unlocks the bellkeeper evidence", () => {
    let game: GameState = { ...createGameState("solo", ["Ada"], 1_000), phase: "PUZZLE", deadlineAt: 600_000 };
    game = reduceGame(game, { type: "SET_PUZZLE_INPUT", symbols: ["eye", "thorn", "bell", "moon"] }, 2_000);
    game = reduceGame(game, { type: "SUBMIT_PUZZLE" }, 2_100);
    expect(game.puzzleMistakes).toBe(1);
    expect(game.deadlineAt).toBe(585_000);
    game = reduceGame(game, { type: "SET_PUZZLE_INPUT", symbols: PUZZLE_SEQUENCE }, 2_200);
    game = reduceGame(game, { type: "SUBMIT_PUZZLE" }, 2_300);
    expect(game.phase).toBe("INTERROGATION");
    expect(game.discoveredClues).toContain("diagram");
  });

  it("moves timed investigation to evidence review authoritatively", () => {
    const game = { ...createGameState("solo", ["Ada"], 1_000), phase: "INVESTIGATION" as const, currentLocation: "library" as const, deadlineAt: 2_000 };
    const expired = applyTimeout(game, 2_001);
    expect(expired.phase).toBe("EVIDENCE_REVIEW");
    expect(expired.currentLocation).toBeNull();
  });

  it("keeps votes private in state and scores the canonical culprit", () => {
    let game: GameState = { ...createGameState("solo", ["Ada"], 1_000), phase: "PRIVATE_VOTE" };
    game = reduceGame(game, { type: "CAST_VOTE", playerId: "solo", suspectId: CULPRIT }, 2_000);
    game = reduceGame(game, { type: "BEGIN_DISCUSSION" }, 2_100);
    game = reduceGame(game, { type: "BEGIN_FINAL_ACCUSATION" }, 2_200);
    game = reduceGame(game, { type: "FINAL_ACCUSE", suspectId: CULPRIT }, 2_300);
    const result = calculateScore({ ...game, discoveredClues: Object.keys(CLUES), puzzleSolved: true });
    expect(result.score).toBeGreaterThanOrEqual(850);
  });

  it("has a coherent solution reference for every hotspot and culprit", () => {
    const ids = new Set(Object.keys(CLUES));
    for (const location of LOCATIONS) for (const hotspot of location.hotspots) expect(ids.has(hotspot.clueId)).toBe(true);
    expect(SUSPECTS.some((suspect) => suspect.id === CULPRIT)).toBe(true);
    expect(PUZZLE_SEQUENCE).toEqual(["moon", "bell", "thorn", "eye"]);
  });
});
