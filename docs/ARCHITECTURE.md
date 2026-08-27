# Architecture

## One deployable game

BLACK BELL ships as one Vinext/OpenAI Sites application:

- `/` — title, intentional solo mode, and the complete Case 01 scene engine;
- `/host` — shared multiplayer display and authoritative host controls;
- `/join` — thumb-first private phone controller;
- `/api/game` — validated room creation, joining, recovery, polling, and game commands;
- D1 `DB` — durable room aggregates and revisions;
- `packages/shared` — content, types, reducer, scoring, and public/private view contracts.

This replaces the Milestone 1 split deployment. The production browser never tries to reach port 3001.

## State and authority

`GameState` is a serializable room aggregate with an explicit phase union. `reduceGame` is the only episode-rule mutator. Multiplayer actions run through the same reducer on the server; solo uses it locally.

The server controls phase transitions, deadlines, role assignment, evidence, puzzle state, votes, the accusation, room capacity, names, tokens, and recovery. Clients send intentions and render views. They do not choose the culprit or infer private state.

## Persistence and concurrency

D1 stores one JSON aggregate per four-character room code with a numeric revision and update time. Mutations use compare-and-swap updates (`WHERE revision = ?`) and retry bounded conflicts. Recent action IDs make normal network retries idempotent. Rooms expire after two inactive hours.

Runtime initialization uses two prepared schema statements; the same schema is packaged in `drizzle/0000_case_rooms.sql` for deployment migrations.

## Public and private views

The host receives player names, presence/readiness, public evidence, shared scene state, and vote totals only after every vote is sealed. Phones receive one player’s role and the latest specialist deduction or interrogation observation. Session tokens are SHA-256 hashed before persistence and never enter public snapshots.

## Recovery

Host and player credentials live in per-tab session storage. Refreshing or waking a phone reloads the same seat and resumes polling. Wrong codes, duplicate names, full rooms, started games, expired rooms, invalid tokens, revision conflicts, and connection loss map to in-world error messages rather than raw exceptions.

## Transport

Active clients poll every 750–800 ms and back off to 1.2–1.4 seconds in the lobby. This same-origin HTTP design is intentionally compatible with the available Sites+D1 deployment. The reducer/view boundary allows a later Durable Object/WebSocket transport without rewriting gameplay.

## Security

- API inputs are parsed with Zod.
- Host/player actions are separately allow-listed.
- Secure random tokens authorize seats; hashes are stored in D1.
- Votes and role clues are redacted by the server selector.
- Browser clients never receive a separate canonical-solution payload.
- `.env*`, build output, caches, and test artifacts are ignored.
