import mongoose from "mongoose";

/**
 * Mongoose view of Better Auth's `user` collection.
 *
 * Better Auth (running in the Next.js app) creates the documents. Express reads
 * them for authentication and updates `role`, `isActive`, `phone`, `name` and
 * `image` on the very same documents.
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    role: {
      type: String,
      enum: ["customer", "manager", "admin"],
      default: "customer",
      index: true,
    },
    isActive: { type: Boolean, default: true },
    phone: { type: String, default: "" },
    /** True for accounts created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
  },
  {
    collection: "user", // must match Better Auth's collection name exactly
    timestamps: true,
    minimize: false,
  }
);

export const User = mongoose.model("User", userSchema);
