import mongoose from "mongoose";

/**
 * A customer's application to become a Catering Manager.
 * Admin approves it (user role -> manager + business profile created) or rejects it.
 */
const partnerRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    businessName: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    contactNumber: { type: String, default: "" },
    address: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    adminNote: { type: String, default: "" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

partnerRequestSchema.index({ status: 1, createdAt: -1 });

export const PartnerRequest = mongoose.model("PartnerRequest", partnerRequestSchema);
