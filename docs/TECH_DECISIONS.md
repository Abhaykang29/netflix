# Technical Decisions

## Rendering: React + CSS scene composition

Episode 01 stays in the existing Vinext/React application. Investigation rooms use layered CSS scenery, perspective, masks, gradients, textures, and accessible hotspot buttons. Dialogue, evidence, controller views, and all critical interactions remain semantic DOM.

Phaser and PixiJS were evaluated. Phaser offers useful scene/audio/input primitives, but this episode is dominated by dialogue, evidence review, private text, forms, and accessible click targets rather than physics or dense sprites. Adding a second scene framework would slow delivery and complicate server-driven rendering. PixiJS remains a future option for richer parallax rooms if profiling shows the DOM approach has reached its limit.

Godot, raylib, SDL, and Emscripten/WASM are rejected for Case 01. They add payload, startup, tooling, accessibility, and controller-integration cost without solving a CPU-heavy problem.

## Game engine: data + pure reducer

Case content lives in `content/case-01.ts`. The engine lives in `packages/shared/src/game.ts` and exposes a pure, deterministic reducer plus public/private view selectors. UI components render the current explicit phase rather than using routes as game scenes.

The same content and reducer drive:

- deliberate one-player play in the browser;
- authoritative multiplayer actions on the server;
- unit/integration tests;
- accelerated E2E runs.

## Production networking: same-origin HTTP + D1

The previous deployment failed because the Sites frontend attempted to connect to an undeployed Socket.IO service on port 3001.

Production uses one Sites deployment:

- Vinext hosts `/`, `/join`, assets, and `/api/game`;
- `/api/game` validates host/player tokens and applies game commands;
- D1 stores one JSON room aggregate per code with a numeric revision;
- clients poll same-origin state at 750 ms while active, 1.5 s while waiting, and back off on connection loss;
- mutations include the caller’s last revision and are idempotent by action ID;
- public and private selectors prevent role clues, individual votes, and the canonical solution from leaking to other clients.

Short polling is a conscious platform choice. Sites exposes D1 but not a Durable Object declaration in `.openai/hosting.json`. HTTP keeps the entire game in one remotely deployable service today. The transport can later be replaced by a Durable Object or a dedicated WebSocket service without changing the reducer or UI protocol.

## Persistence and recovery

Room aggregates survive isolate restarts and browser refreshes. Host and player tokens are random, stored only in device storage, and never returned in public state. Rooms expire after two hours of inactivity. Solo saves only device-local progress because it is intentionally not a shared authoritative session.

## Assets and audio

The first episode uses original CSS-created environments and Web Audio synthesis for restrained ambience and interaction cues. No information relies on sound. Generated or external media added later must be recorded in `docs/ASSET_SOURCES.md`.

## Deployment

OpenAI Sites remains the deploy target because it is available in the current environment, supports the existing Vinext build, provides D1, and gives the project one same-origin public URL. A Node deployment on Railway, Render, or Fly would support Socket.IO directly but requires separate account credentials and would duplicate the current hosting pipeline.
