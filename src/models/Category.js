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
  },
  { timestamps: true }
);

export const Category = mongoose.model("Category", categorySchema);
