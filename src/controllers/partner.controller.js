import { PartnerRequest } from "../models/PartnerRequest.js";
import { createNotification, notifyAllAdmins } from "../services/notification.service.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";

/**
 * POST /api/partner-requests (customer)
 * Apply to become a Catering Manager. Users can never make themselves managers —
 * an admin must approve the application first.
 */
export const applyAsPartner = asyncHandler(async (req, res) => {
  const { businessName, description, contactNumber, address } = req.validated.body;

  const pending = await PartnerRequest.findOne({ userId: req.user._id, status: "pending" }).lean();
  if (pending) {
    throw ApiError.conflict("You already have an application under review. We'll notify you as soon as it's processed.", {
      code: "APPLICATION_PENDING",
    });
  }

  const request = await PartnerRequest.create({
    userId: req.user._id,
    businessName,
    description,
    contactNumber,
    address,
    status: "pending",
  });

  await notifyAllAdmins({
    type: "partner_request",
    title: "New Catering Partner application",
    message: `${req.user.name} (${req.user.email}) applied with “${businessName}”.`,
    link: "/dashboard/admin/managers?tab=requests",
  });

  await createNotification({
    userId: req.user._id,
    type: "partner_request_submitted",
    title: "Application submitted",
    message: `Your application for “${businessName}” was sent to the CaterPro team for review.`,
    link: "/partner",
  });

  return sendSuccess(res, request.toObject(), { status: 201 });
});

/** GET /api/partner-requests/me (customer) — the customer's latest application (or null). */
export const getMyPartnerRequest = asyncHandler(async (req, res) => {
  const request = await PartnerRequest.findOne({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(
    res,
    request
      ? {
          _id: String(request._id),
          businessName: request.businessName,
          description: request.description ?? "",
          contactNumber: request.contactNumber ?? "",
          address: request.address ?? "",
          status: request.status,
          adminNote: request.adminNote ?? "",
          reviewedAt: request.reviewedAt ?? null,
          createdAt: request.createdAt,
        }
      : null
  );
});
