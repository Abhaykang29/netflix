import type { GameState } from "./game";
import type { RoleId, SuspectId } from "./case-01";

export interface PublicPlayerView { id: string; name: string; connected: boolean; ready: boolean }

export interface GameRoomView {
  game: Omit<GameState, "players" | "votes"> & {
    players: PublicPlayerView[];
    voteCounts: Partial<Record<SuspectId, number>>;
    votesComplete: boolean;
  };
  private?: {
    playerId: string;
    roleId: RoleId;
    roleName: string;
    roleFlavor: string;
    clueTitle?: string;
    clueText?: string;
  };
}

export interface GameApiErrorPayload { code: string; message: string }
