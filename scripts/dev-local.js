/**
 * Local development helper for machines without MongoDB / Atlas credentials.
 *
 * Starts a persistent single-node MongoDB REPLICA SET (data in backend/.mongo-data)
 * on 127.0.0.1:27017 — matching the default MONGODB_URI in backend/.env — then
 * boots the normal API server (src/server.js).
 *
 * Why a replica set? Better Auth's MongoDB adapter uses transactions, which
 * MongoDB only supports on a replica set (Atlas is always a replica set).
 *
 * Usage:  npm run dev:local
 * (In production / with Atlas credentials use `npm run dev` instead.)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, "../.mongo-data");
fs.mkdirSync(dbPath, { recursive: true });

const replset = await MongoMemoryReplSet.create({
  replSet: {
    count: 1,
    name: "testset",
    storageEngine: "wiredTiger",
    configSettings: { electionTimeoutMillis: 5000 },
  },
  instanceOpts: [{ port: 27017, dbPath }],
});

console.log(`[dev-local] Local MongoDB replica set ready at ${replset.getUri()}`);

async function stopMongod() {
  await replset.stop().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", stopMongod);
process.on("SIGTERM", stopMongod);

await import("../src/server.js");
