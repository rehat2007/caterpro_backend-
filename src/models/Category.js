import mongoose from "mongoose";

/** Catering category (Wedding, Corporate, Birthday, Outdoor, Family Gathering...). */
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    /** Optional lucide icon name chosen by the admin (e.g. "Cake"). */
    icon: { type: String, default: "UtensilsCrossed" },
    /** True for categories created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Category = mongoose.model("Category", categorySchema);
