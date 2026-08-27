# Open-Source Research

Research completed 2026-08-26. License claims were checked against each repository’s license file. BLACK BELL currently adopts architectural ideas only; no third-party source or artwork has been copied.

| Repository | Stack / license | Relevant architecture or mechanic | Decision for BLACK BELL |
| --- | --- | --- | --- |
| [phaserjs/phaser](https://github.com/phaserjs/phaser) | TypeScript 2D engine, MIT | Scenes, cameras, input, tweens, particles, audio, atlases | Strong future renderer; unnecessary for the DOM-heavy first case. |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | TypeScript renderer, MIT | Layered scene graph, filters, masks, asset bundles | Future option for richer host scenes. |
| [godotengine/godot](https://github.com/godotengine/godot) | C++ engine, MIT | Editor-authored scenes and Web exports | Rejected for Case 01 due WASM payload and React/controller integration cost. |
| [mozilla/BrowserQuest](https://github.com/mozilla/BrowserQuest) | JS/Node, MPL-2.0; content CC-BY-SA | Shared protocol, server/client split, WebSockets | Architecture reference only; do not copy art or MPL files. |
| [colyseus/colyseus](https://github.com/colyseus/colyseus) | TS multiplayer, MIT | Server rooms, reconnection, state filtering | Model for room ownership and private views. |
| [boardgameio/boardgame.io](https://github.com/boardgameio/boardgame.io) | TS turn engine, MIT | Pure moves, phases, logs, player-view redaction | Direct inspiration for reducer and selectors. |
| [socketio/socket.io](https://github.com/socketio/socket.io) | TS realtime, MIT | Rooms, ACKs, reconnect, polling fallback | Existing prototype reference; not production transport on Sites. |
| [cloudflare/partykit](https://github.com/cloudflare/partykit) | TS Durable Objects, ISC | One room per Durable Object, hibernating WebSockets | Best future realtime migration if the host exposes DO bindings. |
| [faluciano/buzz-tv-party-game](https://github.com/faluciano/buzz-tv-party-game) | TS/React, MIT | TV host + phone controllers, QR rooms, reconnect | Closest UX/topology reference. |
| [tdelta/SynergyQuest](https://github.com/tdelta/SynergyQuest) | Unity/C#/JS, GPLv3 with exceptions | Phones as no-install controllers, slot assignment | UX reference only due license/assets. |
| [inkle/ink](https://github.com/inkle/ink) | C# narrative runtime, MIT | Choices, variables, visits, saveable story state | Content-model reference; custom lightweight data is enough now. |
| [liana-p/narrat-engine](https://github.com/liana-p/narrat-engine) | TS/Vue narrative engine, MIT | Dialogue, objectives, inventory, saves, audio stores | Store-boundary reference; not adopting the Vue runtime. |
| [YarnSpinnerTool/YarnSpinner](https://github.com/YarnSpinnerTool/YarnSpinner) | C# dialogue compiler, MIT | Writer-editable lines, choices, commands | Dialogue contract reference. |
| [raysan5/raylib](https://github.com/raysan5/raylib) | C99 engine, zlib | Small rendering/audio/input API and HTML5 target | No existing native mechanic justifies adoption. |
| [libsdl-org/SDL](https://github.com/libsdl-org/SDL) | C platform layer, zlib | Portable input/audio/render abstraction | No advantage for this UI-led episode. |
| [emscripten-core/emscripten](https://github.com/emscripten-core/emscripten) | C/C++→WASM toolchain, MIT/NCSA | Native reuse, virtual FS, browser deployment | Rejected until a substantial licensed native component exists. |
| [AlexNisnevich/untrusted](https://github.com/AlexNisnevich/untrusted) | Browser JS puzzle, CC-BY-NC-SA | Diegetic puzzle manipulation | Inspiration only; license is unsuitable for reuse here. |

## Decision

Use React/semantic DOM for the host and controller, a data-driven pure reducer for episode logic, and layered CSS environments for Case 01. Keep rendering and transport replaceable. Do not introduce WASM. Do not copy demo assets from otherwise permissive projects.
