import mongoose from "mongoose";

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "in_progress",
  "completed",
  "rejected",
  "cancelled",
];

export const EVENT_TYPES = [
  "Wedding",
  "Corporate",
  "Birthday",
  "Outdoor",
  "Family Gathering",
  "Other",
];

/** Snapshot of the package at booking time (keeps history intact if the package changes). */
const menuItemSnapshotSchema = new mongoose.Schema(
  {
    name: String,
    description: String,
    foodCategory: String,
    image: String,
  },
  { _id: false }
);

const packageSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    image: { type: String, default: "" },
    pricePerPerson: { type: Number, required: true },
    minGuests: { type: Number, required: true },
    categoryName: { type: String, default: "" },
    menuItems: { type: [menuItemSnapshotSchema], default: [] },
    additionalInfo: { type: String, default: "" },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    by: { type: String, default: "" },
  },
  { _id: false }
);

const issueSchema = new mongoose.Schema(
  {
    isFlagged: { type: Boolean, default: false },
    reason: { type: String, default: "" },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reportedAt: { type: Date },
    status: {
      type: String,
      enum: ["none", "open", "resolved", "dismissed"],
      default: "none",
    },
    resolutionNote: { type: String, default: "" },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolvedAt: { type: Date },
  },
  { _id: false }
);

/** A customer's booking request and its full lifecycle. */
const bookingSchema = new mongoose.Schema(
  {
    bookingCode: { type: String, required: true, unique: true, index: true },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    packageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Package",
      required: true,
      index: true,
    },

    // Denormalised snapshots so history never changes when profiles/packages are edited.
    customerSnapshot: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
    },
    managerSnapshot: {
      businessName: { type: String, default: "" },
      contactNumber: { type: String, default: "" },
      address: { type: String, default: "" },
    },
    packageSnapshot: { type: packageSnapshotSchema, required: true },

    eventType: { type: String, enum: EVENT_TYPES, required: true },
    eventDate: { type: Date, required: true },
    eventLocation: { type: String, required: true, trim: true },
    guestCount: { type: Number, required: true, min: 1 },
    specialInstructions: { type: String, default: "" },

    /** Always calculated on the server: packageSnapshot.pricePerPerson × guestCount (BDT). */
    totalAmount: { type: Number, required: true, min: 0 },

    status: { type: String, enum: BOOKING_STATUSES, default: "pending", index: true },
    paymentStatus: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },

    rejectionReason: { type: String, default: "" },
    cancellationReason: { type: String, default: "" },
    statusHistory: { type: [statusHistorySchema], default: [] },

    paidAt: { type: Date },
    issue: { type: issueSchema, default: () => ({}) },
    /** True for bookings created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

bookingSchema.index({ customerId: 1, createdAt: -1 });
bookingSchema.index({ managerId: 1, status: 1, eventDate: 1 });
bookingSchema.index({ status: 1, paymentStatus: 1 });
bookingSchema.index({ eventDate: 1 });

export const Booking = mongoose.model("Booking", bookingSchema);
