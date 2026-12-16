import { env } from "../config/env.js";
import { Booking } from "../models/Booking.js";
import { ManagerProfile } from "../models/ManagerProfile.js";
import { Package } from "../models/Package.js";
import { PartnerRequest } from "../models/PartnerRequest.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { withPackageRelations } from "../utils/format.js";
import { escapeRegex } from "../validators/common.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { createNotification } from "../services/notification.service.js";
import {
  partnerApprovedEmail,
  partnerRejectedEmail,
  sendEmail,
} from "../services/email.service.js";

function managerSummary(user, profile) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    phone: user.phone ?? "",
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
    business: profile
      ? {
          businessName: profile.businessName,
          description: profile.description ?? "",
          contactNumber: profile.contactNumber ?? "",
          address: profile.address ?? "",
          businessImage: profile.businessImage ?? "",
        }
      : null,
  };
}

/** GET /api/admin/managers — list all catering managers with package/booking counts. */
export const listManagers = asyncHandler(async (req, res) => {
  const { search, isActive, page, limit } = req.validated.query;

  const filter = { role: "manager" };
  if (search) {
    filter.$or = [
      { name: { $regex: escapeRegex(search), $options: "i" } },
      { email: { $regex: escapeRegex(search), $options: "i" } },
    ];
  }
  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const ids = users.map((user) => user._id);
  const [profiles, packageCounts, bookingCounts] = await Promise.all([
    ManagerProfile.find({ userId: { $in: ids } }).lean(),
    Package.aggregate([
      { $match: { managerId: { $in: ids }, isDeleted: false } },
      { $group: { _id: "$managerId", count: { $sum: 1 } } },
    ]),
    Booking.aggregate([
      { $match: { managerId: { $in: ids } } },
      {
        $group: {
          _id: "$managerId",
          bookings: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
  const packageMap = new Map(packageCounts.map((row) => [String(row._id), row.count]));
  const bookingMap = new Map(bookingCounts.map((row) => [String(row._id), row]));

  const items = users.map((user) => ({
    ...managerSummary(user, profileMap.get(String(user._id))),
    packagesCount: packageMap.get(String(user._id)) ?? 0,
    bookingsCount: bookingMap.get(String(user._id))?.bookings ?? 0,
    completedCount: bookingMap.get(String(user._id))?.completed ?? 0,
  }));

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/admin/managers/:id — manager details + packages + bookings + stats. */
export const getManagerDetail = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const user = await User.findOne({ _id: id, role: "manager" }).lean();
  if (!user) {
    throw ApiError.notFound("Catering manager not found.", { code: "MANAGER_NOT_FOUND" });
  }

  const [profile, packages, bookings, bookingStats, txStats] = await Promise.all([
    ManagerProfile.findOne({ userId: user._id }).lean(),
    Package.find({ managerId: user._id, isDeleted: false }).sort({ createdAt: -1 }).limit(50).lean(),
    Booking.find({ managerId: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
    Booking.aggregate([
      { $match: { managerId: user._id } },
      {
        $group: {
          _id: null,
          totalBookings: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          awaitingPayment: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$status", "completed"] }, { $eq: ["$paymentStatus", "unpaid"] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Transaction.aggregate([
      { $match: { managerId: user._id, status: "paid" } },
      { $group: { _id: null, revenue: { $sum: "$amountBDT" }, count: { $sum: 1 } } },
    ]),
  ]);

  const formattedPackages = await withPackageRelations(packages);
  const stats = bookingStats[0] ?? { totalBookings: 0, completed: 0, awaitingPayment: 0 };

  return sendSuccess(res, {
    manager: managerSummary(user, profile),
    stats: {
      totalBookings: stats.totalBookings,
      completedEvents: stats.completed,
      awaitingPayment: stats.awaitingPayment,
      totalRevenue: txStats[0]?.revenue ?? 0,
      successfulTransactions: txStats[0]?.count ?? 0,
      totalPackages: formattedPackages.length,
    },
    packages: formattedPackages,
    bookings,
  });
});

/**
 * POST /api/admin/managers — create a brand-new Catering Manager account.
 * Better Auth owns password hashing, so we call its public sign-up endpoint
 * server-to-server and then promote the new user to manager + business profile.
 */
export const createManager = asyncHandler(async (req, res) => {
  const { name, email, password, businessName, description, contactNumber, address } =
    req.validated.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail }).select("_id").lean();
  if (existing) {
    throw ApiError.conflict("An account with this email already exists. Promote that user instead.", {
      code: "EMAIL_IN_USE",
    });
  }

  let signUpResponse;
  try {
    signUpResponse = await fetch(`${env.betterAuthUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: env.betterAuthUrl },
      body: JSON.stringify({ name, email: normalizedEmail, password }),
    });
  } catch (error) {
    console.error("[admin] Better Auth sign-up request failed:", error.message);
    throw new ApiError(502, "Could not reach the authentication service to create the manager account.", {
      code: "AUTH_UNAVAILABLE",
    });
  }

  const signUpBody = await signUpResponse.json().catch(() => ({}));
  if (!signUpResponse.ok) {
    const message = signUpBody?.message ?? "Could not create the manager account.";
    throw ApiError.badRequest(message, { code: signUpBody?.code ?? "AUTH_ERROR" });
  }

  // Locate the freshly created user (prefer the id returned by Better Auth).
  const createdId = signUpBody?.user?.id;
  let user = null;
  if (createdId) user = await User.findById(createdId);
  if (!user) user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new ApiError(502, "The account was created but could not be found. Please try again.", {
      code: "AUTH_ERROR",
    });
  }

  user.role = "manager";
  user.isActive = true;
  await user.save();

  const profile = await ManagerProfile.findOneAndUpdate(
    { userId: user._id },
    {
      $set: { businessName, description: description ?? "", contactNumber: contactNumber ?? "", address: address ?? "" },
      $setOnInsert: { userId: user._id, businessImage: "" },
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  await createNotification({
    userId: user._id,
    type: "role_changed",
    title: "Welcome to CaterPro as a Catering Manager",
    message: `An administrator created a Catering Manager account for ${businessName}. Complete your business profile and publish your first package.`,
    link: "/dashboard/manager/profile",
  });
  sendEmail({ to: user.email, ...partnerApprovedEmail(user, profile) });

  return sendSuccess(res, managerSummary(user.toObject(), profile), { status: 201 });
});

/** PATCH /api/admin/managers/:id/status — activate or deactivate a manager account. */
export const updateManagerStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { isActive } = req.validated.body;

  const user = await User.findOneAndUpdate(
    { _id: id, role: "manager" },
    { $set: { isActive } },
    { returnDocument: "after" }
  ).lean();
  if (!user) {
    throw ApiError.notFound("Catering manager not found.", { code: "MANAGER_NOT_FOUND" });
  }

  await createNotification({
    userId: user._id,
    type: "account_status",
    title: isActive ? "Your partner account was reactivated" : "Your partner account was deactivated",
    message: isActive
      ? "A CaterPro administrator reactivated your account. Your published packages are visible to customers again."
      : "A CaterPro administrator deactivated your account. Your packages are hidden from customers until the account is reactivated.",
    link: isActive ? "/dashboard/manager" : "",
  });

  const profile = await ManagerProfile.findOne({ userId: user._id }).lean();
  return sendSuccess(res, managerSummary(user, profile));
});

/** GET /api/admin/partner-requests — applications to become a Catering Manager. */
export const listPartnerRequests = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;

  const filter = {};
  if (status) filter.status = status;

  const [requests, total] = await Promise.all([
    PartnerRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PartnerRequest.countDocuments(filter),
  ]);

  const userIds = [...new Set(requests.map((request) => String(request.userId)))];
  const users = await User.find({ _id: { $in: userIds } })
    .select("name email phone image role")
    .lean();
  const userMap = new Map(users.map((user) => [String(user._id), user]));

  const items = requests.map((request) => {
    const user = userMap.get(String(request.userId));
    return {
      _id: String(request._id),
      userId: String(request.userId),
      businessName: request.businessName,
      description: request.description ?? "",
      contactNumber: request.contactNumber ?? "",
      address: request.address ?? "",
      status: request.status,
      adminNote: request.adminNote ?? "",
      reviewedAt: request.reviewedAt ?? null,
      createdAt: request.createdAt,
      user: user
        ? { id: String(user._id), name: user.name, email: user.email, phone: user.phone ?? "", image: user.image ?? null, role: user.role }
        : null,
    };
  });

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/**
 * PATCH /api/admin/partner-requests/:id — approve (customer -> manager + business profile)
 * or reject the application. Sends an in-app notification + email to the applicant.
 */
export const reviewPartnerRequest = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { action, adminNote } = req.validated.body;

  const request = await PartnerRequest.findById(id);
  if (!request) {
    throw ApiError.notFound("Partner request not found.", { code: "REQUEST_NOT_FOUND" });
  }
  if (request.status !== "pending") {
    throw ApiError.badRequest(`This application has already been ${request.status}.`, {
      code: "ALREADY_REVIEWED",
    });
  }

  const user = await User.findById(request.userId);
  if (!user) {
    throw ApiError.notFound("The applicant's account no longer exists.", { code: "USER_NOT_FOUND" });
  }

  request.status = action === "approve" ? "approved" : "rejected";
  request.adminNote = adminNote ?? "";
  request.reviewedBy = req.user._id;
  request.reviewedAt = new Date();
  await request.save();

  if (action === "approve") {
    user.role = "manager";
    user.isActive = true;
    await user.save();

    const profile = await ManagerProfile.findOneAndUpdate(
      { userId: user._id },
      {
        $set: {
          businessName: request.businessName,
          description: request.description ?? "",
          contactNumber: request.contactNumber ?? "",
          address: request.address ?? "",
        },
        $setOnInsert: { userId: user._id, businessImage: "" },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    await createNotification({
      userId: user._id,
      type: "partner_approved",
      title: "Your Catering Partner application was approved",
      message: `${request.businessName} is now a verified Catering Manager account. Complete your profile and publish your first package.`,
      link: "/dashboard/manager/profile",
    });
    sendEmail({ to: user.email, ...partnerApprovedEmail(user, profile) });

    return sendSuccess(res, { status: request.status, userId: String(user._id), message: `${user.name} is now a Catering Manager.` });
  }

  await createNotification({
    userId: user._id,
    type: "partner_rejected",
    title: "Update on your Catering Partner application",
    message: adminNote
      ? `Your application for ${request.businessName} was not approved. Note: ${adminNote}`
      : `Your application for ${request.businessName} was not approved at this time.`,
    link: "/partner",
  });
  sendEmail({ to: user.email, ...partnerRejectedEmail(user, request, adminNote) });

  return sendSuccess(res, { status: request.status, userId: String(user._id), message: "Application rejected and the applicant was notified." });
});
