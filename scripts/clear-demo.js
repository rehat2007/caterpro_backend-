/**
 * Remove ALL demo data from the database (demo accounts + everything they own).
 *
 * Usage:
 *   npm run seed:clear                    # removes all demo accounts + demo data
 *   npm run seed:clear -- --keep-admin    # same, but keeps admin account(s) as permanent accounts
 *
 * Uses the same MONGODB_URI as the API (backend/.env). Real accounts and data created
 * outside the demo accounts are not touched. See scripts/demo-cleanup.js for details.
 */
import { connectDB, disconnectDB } from "../src/config/db.js";
import { clearDemoData } from "./demo-cleanup.js";
import { DEMO_EMAILS } from "./demo-config.js";

const keepAdmin = process.argv.includes("--keep-admin");

try {
  await connectDB();
  console.log("Removing demo data (demo accounts + everything owned by them)...");
  console.log(`Demo account emails: ${DEMO_EMAILS.join(", ")}`);
  if (keepAdmin) console.log("--keep-admin: admin accounts will be kept as permanent accounts.");
  await clearDemoData({ log: (line) => console.log(line), keepAdmin });
  console.log("\n✔ Demo data removed. Non-demo data was not touched.");
  await disconnectDB();
  process.exit(0);
} catch (error) {
  console.error("[seed:clear] Failed:", error);
  await disconnectDB().catch(() => {});
  process.exit(1);
}
