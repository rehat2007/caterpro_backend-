import mongoose from "mongoose";

/** Business profile of a catering manager (one per manager user). */
const managerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    businessName: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    contactNumber: { type: String, default: "" },
    address: { type: String, default: "" },
    businessImage: { type: String, default: "" },
  },
  { timestamps: true }
);

export const ManagerProfile = mongoose.model("ManagerProfile", managerProfileSchema);
