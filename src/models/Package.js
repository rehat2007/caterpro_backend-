import mongoose from "mongoose";

export const FOOD_CATEGORIES = [
  "Appetizer",
  "Main Course",
  "Dessert",
  "Beverage",
  "Snacks",
  "Other",
];

/** One dish inside a package (menu items live inside the package — no separate menu collection). */
const menuItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    foodCategory: { type: String, enum: FOOD_CATEGORIES, default: "Other" },
    image: { type: String, default: "" },
  },
  { timestamps: false }
);

/** Catering package published by a manager. */
const packageSchema = new mongoose.Schema(
  {
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    image: { type: String, required: true },
    gallery: { type: [String], default: [] },
    /** Fixed price per person in BDT. */
    pricePerPerson: { type: Number, required: true, min: 1 },
    minGuests: { type: Number, required: true, min: 1 },
    menuItems: {
      type: [menuItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "A package must include at least one menu item.",
      },
    },
    additionalInfo: { type: String, default: "" },
    /** Manager-controlled availability. */
    isPublished: { type: Boolean, default: true },
    /** Admin moderation: hidden packages disappear from public listings. */
    isHidden: { type: Boolean, default: false },
    /** Soft delete — set when a package has bookings so history stays intact. */
    isDeleted: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    /** True for packages created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

packageSchema.index({
  isDeleted: 1,
  isPublished: 1,
  isHidden: 1,
  categoryId: 1,
  pricePerPerson: 1,
  createdAt: -1,
});

export const Package = mongoose.model("Package", packageSchema);
