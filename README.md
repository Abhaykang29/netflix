# Black Bell

Black Bell is the first vertical slice of a reusable shared-screen narrative game engine. A laptop, desktop, or TV browser hosts the room; 2–8 players join instantly from phone browsers for private information and simple controls. This repository currently implements **Milestone 1 only: the multiplayer foundation**.

## What works

- Cinematic host title screen and lobby
- Four-character room creation with unambiguous codes
- QR and manual phone joining
- Two to eight controller tabs or phones
- Duplicate-name resolution and eight-player capacity
- Phone-to-host “ring the bell” signal
- Host and player refresh/reconnect tokens
- Authoritative, Zod-validated Socket.IO server state
- Unit and live-socket integration tests

Solo play, roles, private clues, story phases, locations, and accusation mechanics begin in Milestone 2 and later.

## Requirements

- Node.js 22.13 or newer
- npm 10 or newer

## Install and run

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. The realtime server listens on port `3001`.

### Join from a phone

The phone and host must be on the same Wi-Fi. Open the host using the laptop’s LAN address, for example `http://192.168.1.25:3000`, so the displayed QR contains that reachable address. Set `NEXT_PUBLIC_SOCKET_URL=http://192.168.1.25:3001` and add the web origin to `ALLOWED_ORIGINS` when using a fixed LAN address. Guest Wi-Fi that isolates devices will block local joining.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the web app and realtime server together |
| `npm run build` | Typecheck and build both deployable units |
| `npm test` | Run unit and Socket.IO integration tests |
| `npm run lint` | Check source style and common errors |
| `npm run format` | Format the repository with Prettier |

## Repository shape

```text
app/                     Vinext/React host and phone routes
apps/server/             Authoritative Node.js + Socket.IO server
components/              Shared presentation components
lib/                     Browser socket and session helpers
packages/shared/         Validated protocol and public types
docs/                    Architecture, design, and roadmap
```

## Deployment

The Sites-compatible frontend and the long-lived Node Socket.IO server are separate deployables. The frontend can be hosted on an edge/static platform; the realtime server needs a WebSocket-capable Node host. Milestone 1 stores rooms in memory and therefore runs as a single server instance.
