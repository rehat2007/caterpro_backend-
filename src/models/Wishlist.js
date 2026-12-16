import mongoose from "mongoose";

/** A customer's saved (favourite) package. One row per (user, package). */
const wishlistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: "Package", required: true },
  },
  { timestamps: true }
);

wishlistSchema.index({ userId: 1, packageId: 1 }, { unique: true });

export const Wishlist = mongoose.model("Wishlist", wishlistSchema);
