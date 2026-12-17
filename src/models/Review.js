import mongoose from "mongoose";

/** Customer review for a completed & paid booking (one review per booking). */
const reviewSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      unique: true,
      index: true,
    },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: "Package", required: true },

    // Snapshots for testimonials on the home page
    customerName: { type: String, default: "" },
    customerImage: { type: String, default: "" },
    packageName: { type: String, default: "" },

    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    /** True for reviews created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

reviewSchema.index({ packageId: 1, createdAt: -1 });

export const Review = mongoose.model("Review", reviewSchema);
