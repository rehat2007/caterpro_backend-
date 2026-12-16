/**
 * Local development helper for machines without MongoDB / Atlas credentials.
 *
 * Starts a persistent local MongoDB (data stored in backend/.mongo-data)
 * on 127.0.0.1:27017 — matching the default MONGODB_URI in backend/.env —
 * then boots the normal API server (src/server.js).
 *
 * Usage:  npm run dev:local
 * (In production / with Atlas credentials use `npm run dev` instead.)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, "../.mongo-data");
fs.mkdirSync(dbPath, { recursive: true });

const mongod = await MongoMemoryServer.create({
  instance: {
    port: 27017,
    dbPath,
    storageEngine: "wiredTiger",
  },
});

console.log(`[dev-local] Local MongoDB ready at ${mongod.getUri()}`);

async function stopMongod() {
  await mongod.stop().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", stopMongod);
process.on("SIGTERM", stopMongod);

await import("../src/server.js");
