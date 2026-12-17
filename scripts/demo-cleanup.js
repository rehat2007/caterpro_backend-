import mongoose from "mongoose";
import { Booking } from "../src/models/Booking.js";
import { Category } from "../src/models/Category.js";
import { ManagerProfile } from "../src/models/ManagerProfile.js";
import { Notification } from "../src/models/Notification.js";
import { Package } from "../src/models/Package.js";
import { PartnerRequest } from "../src/models/PartnerRequest.js";
import { Review } from "../src/models/Review.js";
import { Transaction } from "../src/models/Transaction.js";
import { User } from "../src/models/User.js";
import { Wishlist } from "../src/models/Wishlist.js";
import { DEMO_CATEGORY_SLUGS, DEMO_EMAILS } from "./demo-config.js";

/**
 * Remove ONLY the demo dataset created by `npm run seed`.
 *
 * How demo data is recognised (so real data is never touched):
 *  - Demo users: `isDemo: true` OR one of the reserved demo emails (handles data seeded
 *    before the isDemo flag existed).
 *  - Demo packages: `isDemo: true` OR owned by a demo manager.
 *  - Demo categories: `isDemo: true` OR one of the reserved demo category slugs.
 *  - Bookings / transactions / reviews: flagged `isDemo: true` OR belonging to a demo
 *    customer/manager/package (this also catches records the demo accounts created while
 *    you were clicking around in the preview).
 *  - Wishlists, notifications, partner requests, manager profiles and Better Auth
 *    sessions/accounts of the demo users.
 *
 * Anything created by other (non-demo) accounts is left untouched.
 */
export async function clearDemoData({ log = () => {}, keepAdmin = false } = {}) {
  // 1) Demo accounts
  let demoUsers = await User.find({
    $or: [{ isDemo: true }, { email: { $in: DEMO_EMAILS } }],
  })
    .select("_id email role")
    .lean();

  // Optional: keep admin accounts (they are un-tagged so they become permanent, non-demo accounts).
  const keptAdmins = keepAdmin ? demoUsers.filter((user) => user.role === "admin") : [];
  if (keptAdmins.length > 0) {
    const keptIds = keptAdmins.map((user) => user._id);
    await User.updateMany({ _id: { $in: keptIds } }, { $unset: { isDemo: "" } });
    demoUsers = demoUsers.filter((user) => user.role !== "admin");
    log(`  keeping ${keptAdmins.length} admin account(s): ${keptAdmins.map((user) => user.email).join(", ")}`);
  }

  const userIds = demoUsers.map((user) => user._id);

  // 2) Demo packages (flagged, or owned by a demo manager)
  const demoPackageIds = await Package.find({
    $or: [{ isDemo: true }, { managerId: { $in: userIds } }],
  }).distinct("_id");

  const counts = {};

  // 3) Everything tied to demo accounts or demo packages
  counts.bookings = (
    await Booking.deleteMany({
      $or: [
        { isDemo: true },
        { customerId: { $in: userIds } },
        { managerId: { $in: userIds } },
        { packageId: { $in: demoPackageIds } },
      ],
    })
  ).deletedCount;

  counts.transactions = (
    await Transaction.deleteMany({
      $or: [
        { isDemo: true },
        { customerId: { $in: userIds } },
        { managerId: { $in: userIds } },
      ],
    })
  ).deletedCount;

  counts.reviews = (
    await Review.deleteMany({
      $or: [
        { isDemo: true },
        { customerId: { $in: userIds } },
        { managerId: { $in: userIds } },
        { packageId: { $in: demoPackageIds } },
      ],
    })
  ).deletedCount;

  counts.wishlists = (
    await Wishlist.deleteMany({
      $or: [{ userId: { $in: userIds } }, { packageId: { $in: demoPackageIds } }],
    })
  ).deletedCount;

  counts.notifications = (
    await Notification.deleteMany({ userId: { $in: userIds } })
  ).deletedCount;

  counts.partnerRequests = (
    await PartnerRequest.deleteMany({
      $or: [{ userId: { $in: userIds } }, { reviewedBy: { $in: userIds } }],
    })
  ).deletedCount;

  counts.managerProfiles = (
    await ManagerProfile.deleteMany({ userId: { $in: userIds } })
  ).deletedCount;

  counts.packages = (
    await Package.deleteMany({
      $or: [{ isDemo: true }, { _id: { $in: demoPackageIds } }],
    })
  ).deletedCount;

  counts.categories = (
    await Category.deleteMany({
      $or: [{ isDemo: true }, { slug: { $in: DEMO_CATEGORY_SLUGS } }],
    })
  ).deletedCount;

  // 4) Demo accounts in Better Auth (sessions, credential accounts, user documents)
  if (userIds.length > 0) {
    const db = mongoose.connection.db;
    counts.sessions = (await db.collection("session").deleteMany({ userId: { $in: userIds } })).deletedCount;
    counts.betterAuthAccounts = (await db.collection("account").deleteMany({ userId: { $in: userIds } })).deletedCount;
    counts.users = (await User.deleteMany({ _id: { $in: userIds } })).deletedCount;
  } else {
    counts.sessions = 0;
    counts.betterAuthAccounts = 0;
    counts.users = 0;
  }

  const summary = Object.entries(counts)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => `${key}: ${value}`)
    .join(", ");
  log(`  removed → ${counts.users} demo accounts, ${counts.packages} packages, ${counts.bookings} bookings, ${counts.transactions} transactions, ${counts.reviews} reviews, ${counts.categories} categories` + (summary ? "" : " (nothing to remove)"));

  return counts;
}
