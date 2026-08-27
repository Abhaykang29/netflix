import { createRealtimeServer } from "./server.js";

const port = Number(process.env.PORT ?? 3001);
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const server = createRealtimeServer({ port, allowedOrigins });
const listeningPort = await server.listen();
console.log(`[black-bell] realtime server listening on :${listeningPort}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
}
