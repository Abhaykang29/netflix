# Architecture

## Boundary

Milestone 1 has two deployable units and one shared contract:

- `app/`: Vinext/React renders the cinematic host at `/` and the phone controller at `/join`.
- `apps/server/`: a long-lived Node.js process owns rooms and Socket.IO connections.
- `packages/shared/`: Zod input schemas, acknowledgement types, public room snapshots, and constants.

The server is authoritative. Clients request mutations and render complete `RoomState` snapshots; they never decide capacity, identity, names, or connection status.

## Room model

A room has an unambiguous four-character code, a private host token, a `LOBBY` phase, creation time, and up to eight players. Each player has a public ID, display name, connection flag, and a secret reconnect token. Tokens never enter broadcast room snapshots.

Duplicate names receive a numeric suffix case-insensitively. A disconnect retains the player’s position. Rejoining with the token restores the same identity. Rooms are eligible for cleanup ten minutes after the host and every player disconnect.

## Event contract

All client payloads are parsed with Zod before use. Every command responds through an acknowledgement shaped as `{ ok: true, data }` or `{ ok: false, error }`.

| Client event | Purpose |
| --- | --- |
| `createRoom` | Create a room and bind the current socket as host |
| `resumeHost` | Restore host authority after refresh/reconnect |
| `joinRoom` | Join by name or reclaim a player via token |
| `pingHost` | Send the current player’s identity to host sockets only |

| Server event | Purpose |
| --- | --- |
| `roomState` | Complete public snapshot after every relevant change |
| `playerPinged` | Targeted host-only reaction with player name and time |

## Security model

- Important state mutates only in `RoomStore` on the server.
- Zod rejects malformed inputs.
- Opaque random tokens authorize reconnects and are stored in per-tab `sessionStorage`.
- Host-only pings use a separate Socket.IO room.
- `.env*` and generated output are ignored; `.env.example` contains no secrets.

Short room codes are invitations, not strong authentication. Public deployment still needs rate limiting, TLS, abuse controls, and a durable/scalable state adapter.

## Deployment topology

Vinext/Sites targets an edge frontend. Socket.IO relies on a persistent Node HTTP server, so it deploys separately to a WebSocket-capable container or VM. A future multi-instance server needs shared room persistence and a Socket.IO adapter such as Redis. Cloudflare Durable Objects are an alternative transport implementation behind the same public protocol.
