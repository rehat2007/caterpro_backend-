/**
 * Promote an existing account to ADMIN (used to create the first admin, since
 * users can never self-assign the admin role through the app).
 *
 * Usage (after registering the account in the app):
 *   node scripts/promote-admin.js admin@caterpro.com
 *   npm run promote-admin -- admin@caterpro.com
 */
import { connectDB, disconnectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";

const email = (process.argv[2] ?? process.env.ADMIN_EMAIL ?? "").toLowerCase().trim();

if (!email) {
  console.error("Usage: node scripts/promote-admin.js <email>");
  process.exit(1);
}

try {
  await connectDB();

  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role: "admin", isActive: true } },
    { returnDocument: "after" }
  );

  if (!user) {
    console.error(
      `No account found for "${email}". Register it in the app first, then run this script again.`
    );
    await disconnectDB();
    process.exit(1);
  }

  console.log(`✔ ${email} is now an ADMIN (${user.name}).`);
  await disconnectDB();
  process.exit(0);
} catch (error) {
  console.error("Failed to promote admin:", error.message);
  process.exit(1);
}
