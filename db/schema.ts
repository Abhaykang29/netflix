export const createRoomsSql = `
CREATE TABLE IF NOT EXISTS game_rooms (
  code TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  state_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)
`;

export const createUpdatedIndexSql = `
CREATE INDEX IF NOT EXISTS idx_game_rooms_updated_at
ON game_rooms(updated_at)
`;
