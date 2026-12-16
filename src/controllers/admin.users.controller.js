import { Booking } from "../models/Booking.js";
import { ManagerProfile } from "../models/ManagerProfile.js";
import { Package } from "../models/Package.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { escapeRegex } from "../validators/common.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { createNotification } from "../services/notification.service.js";

function userSummary(user, extra = {}) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    phone: user.phone ?? "",
    role: user.role ?? "customer",
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
    ...extra,
  };
}

/** GET /api/admin/users?role=customer&search= — list users of a role with booking counts. */
export const listUsers = asyncHandler(async (req, res) => {
  const { role, search, page, limit } = req.validated.query;

  const filter = { role };
  if (search) {
    filter.$or = [
      { name: { $regex: escapeRegex(search), $options: "i" } },
      { email: { $regex: escapeRegex(search), $options: "i" } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const ids = users.map((user) => user._id);
  const bookingCounts = await Booking.aggregate([
    { $match: { customerId: { $in: ids } } },
    { $group: { _id: "$customerId", count: { $sum: 1 } } },
  ]);
  const bookingMap = new Map(bookingCounts.map((row) => [String(row._id), row.count]));

  const items = users.map((user) =>
    userSummary(user, { bookingsCount: bookingMap.get(String(user._id)) ?? 0 })
  );

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/admin/users/:id — user details + activity summary. */
export const getUserDetail = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const user = await User.findById(id).lean();
  if (!user) {
    throw ApiError.notFound("User not found.", { code: "USER_NOT_FOUND" });
  }

  const result = { user: userSummary(user) };

  if (user.role === "customer") {
    const [statsAgg, recentBookings] = await Promise.all([
      Booking.aggregate([
        { $match: { customerId: user._id } },
        {
          $group: {
            _id: null,
            totalBookings: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
            totalPaid: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalAmount", 0] },
            },
          },
        },
      ]),
      Booking.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);
    const stats = statsAgg[0] ?? { totalBookings: 0, completed: 0, totalPaid: 0 };
    result.stats = {
      totalBookings: stats.totalBookings,
      completedEvents: stats.completed,
      totalPaid: stats.totalPaid,
    };
    result.recentBookings = recentBookings;
  } else if (user.role === "manager") {
    const [profile, packagesCount, totalBookings] = await Promise.all([
      ManagerProfile.findOne({ userId: user._id }).lean(),
      Package.countDocuments({ managerId: user._id, isDeleted: false }),
      Booking.countDocuments({ managerId: user._id }),
    ]);
    result.businessProfile = profile
      ? {
          businessName: profile.businessName,
          description: profile.description ?? "",
          contactNumber: profile.contactNumber ?? "",
          address: profile.address ?? "",
          businessImage: profile.businessImage ?? "",
        }
      : null;
    result.stats = { totalPackages: packagesCount, totalBookings };
  }

  return sendSuccess(res, result);
});

/**
 * PATCH /api/admin/users/:id/role — change a user's role.
 * Guards: cannot change your own role, cannot demote the last admin, and cannot
 * demote a manager who still has active (confirmed/preparing/in-progress) events.
 */
export const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { role } = req.validated.body;

  const target = await User.findById(id);
  if (!target) {
    throw ApiError.notFound("User not found.", { code: "USER_NOT_FOUND" });
  }
  if (String(target._id) === req.user.id) {
    throw ApiError.badRequest("You cannot change your own role.", { code: "SELF_ROLE_CHANGE" });
  }
  if (target.role === role) {
    return sendSuccess(res, userSummary(target.toObject()), {
      meta: { message: `This user already has the ${role} role.` },
    });
  }

  // Never allow removing the last administrator.
  if (target.role === "admin" && role !== "admin") {
    const adminCount = await User.countDocuments({ role: "admin" });
    if (adminCount <= 1) {
      throw ApiError.badRequest("You cannot demote the last administrator account.", {
        code: "LAST_ADMIN",
      });
    }
  }

  // A manager with live events cannot be demoted until those events are finished.
  if (target.role === "manager" && role !== "manager") {
    const activeEvents = await Booking.countDocuments({
      managerId: target._id,
      status: { $in: ["confirmed", "preparing", "in_progress"] },
    });
    if (activeEvents > 0) {
      throw new ApiError(
        409,
        `This manager has ${activeEvents} active confirmed event${activeEvents === 1 ? "" : "s"}. Complete or resolve them before changing the role.`,
        { code: "ACTIVE_EVENTS" }
      );
    }
  }

  const previousRole = target.role;
  target.role = role;
  await target.save();

  // Promoting to manager: make sure a business profile exists.
  let profile = null;
  if (role === "manager") {
    profile = await ManagerProfile.findOneAndUpdate(
      { userId: target._id },
      {
        $setOnInsert: {
          userId: target._id,
          businessName: target.name,
          description: "",
          contactNumber: target.phone ?? "",
          address: "",
          businessImage: "",
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();
  }

  await createNotification({
    userId: target._id,
    type: "role_changed",
    title: "Your account role was updated",
    message:
      role === "manager"
        ? "An administrator upgraded your account to a Catering Manager. Complete your business profile and publish your packages."
        : `An administrator changed your account role from ${previousRole} to ${role}.`,
    link: role === "manager" ? "/dashboard/manager/profile" : role === "admin" ? "/dashboard/admin" : "/dashboard/customer",
  });

  return sendSuccess(
    res,
    userSummary(target.toObject(), profile ? { business: { businessName: profile.businessName } } : {})
  );
});
