# Black Bell

BLACK BELL is a complete short-form cinematic mystery for one player or a shared screen with phone controllers. **Case 01 — The Black Bell** runs about 8–12 minutes and includes three investigation rooms, private role deductions, a cooperative symbol puzzle, three suspects, interrogation, hidden voting, a final accusation, and a complete reveal.

## Play

- **Solo:** open `/`, choose **Solo investigation**, and play with mouse, touch, or keyboard. The personal dossier combines specialist observations so the mode feels deliberate rather than under-filled multiplayer.
- **Multiplayer:** open `/host` on a laptop or television browser. Create a room, then have 2–8 players scan the QR or open `/join` on phones. The first case is paced for 2–4 players.
- No account, install, password, or runtime AI request is required.

## Episode content

- Roles: Investigator, Tracker, Empath, Scholar, and scalable support roles
- Locations: Old Library, Moonlit Greenhouse, Forbidden Society Room
- Puzzle: Moon → Bell → Thorn → Eye, solved by combining role-specific deductions
- Suspects: Mara Vale, Elias Crowe, Inez Harrow
- Canonical solution: [`docs/CASE_01_SOLUTION.md`](docs/CASE_01_SOLUTION.md)

## Architecture

Vinext/React renders the game, phone controller, and semantic interactive scenes. A pure shared reducer owns episode rules. The same-origin `/api/game` service validates multiplayer actions and stores authoritative room aggregates in D1 with optimistic revisions and idempotent action IDs. Clients short-poll the room so the entire production game runs in one Sites deployment—there is no undeployed port-3001 dependency.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/TECH_DECISIONS.md`](docs/TECH_DECISIONS.md), and [`docs/OPEN_SOURCE_RESEARCH.md`](docs/OPEN_SOURCE_RESEARCH.md).

## Local development

```bash
npm install
npm run dev:web
```

Open `http://localhost:3000`.

## Verification

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript validation |
| `npm run lint` | Source quality checks |
| `npm test` | Reducer, room, server, and integration tests |
| `npm run test:e2e` | Complete solo and two-phone multiplayer case runs |
| `npm run build` | Production Sites build |

## Original IP and assets

The public project is original and contains no Netflix branding, characters, actors, dialogue, screenshots, or artwork. Current environments and runtime audio are original code-native assets. Provenance is tracked in [`docs/ASSET_SOURCES.md`](docs/ASSET_SOURCES.md).
