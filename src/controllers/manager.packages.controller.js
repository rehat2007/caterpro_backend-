import { Booking } from "../models/Booking.js";
import { Category } from "../models/Category.js";
import { Package } from "../models/Package.js";
import { Wishlist } from "../models/Wishlist.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { withPackageRelations } from "../utils/format.js";
import { escapeRegex } from "../validators/common.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";

/**
 * Manager package CRUD.
 * Every query is scoped with `managerId: req.user._id`, so a manager can never
 * read or modify another manager's packages.
 */

/** GET /api/manager/packages — own, non-archived packages with search/filter/pagination. */
export const listManagerPackages = asyncHandler(async (req, res) => {
  const { search, category, status, page, limit } = req.validated.query;

  const filter = { managerId: req.user._id, isDeleted: false };
  if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };
  if (status === "published") filter.isPublished = true;
  if (status === "draft") filter.isPublished = false;

  if (category) {
    const cat = await Category.findOne({ slug: category }).select("_id").lean();
    if (!cat) {
      return sendSuccess(res, [], { meta: buildPaginationMeta({ page, limit, total: 0 }) });
    }
    filter.categoryId = cat._id;
  }

  const [docs, total] = await Promise.all([
    Package.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Package.countDocuments(filter),
  ]);

  const data = await withPackageRelations(docs);
  return sendSuccess(res, data, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/manager/packages/:id — one of the manager's own packages. */
export const getManagerPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const pkg = await Package.findOne({
    _id: id,
    managerId: req.user._id,
    isDeleted: false,
  }).lean();
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
});

/** POST /api/manager/packages — create a package with its menu items. */
export const createManagerPackage = asyncHandler(async (req, res) => {
  const { categoryId, gallery, menuItems, additionalInfo, isPublished, isFeatured, ...rest } =
    req.validated.body;

  const category = await Category.findById(categoryId).select("_id").lean();
  if (!category) {
    throw ApiError.badRequest("The selected catering category does not exist.", {
      code: "VALIDATION_ERROR",
      errors: [{ field: "categoryId", message: "Category not found" }],
    });
  }

  const pkg = await Package.create({
    managerId: req.user._id,
    categoryId,
    gallery,
    menuItems,
    additionalInfo,
    isPublished,
    isFeatured,
    ...rest,
  });

  const [formatted] = await withPackageRelations([pkg.toObject()]);
  return sendSuccess(res, formatted, { status: 201 });
});

/** PATCH /api/manager/packages/:id — update fields and/or menu items. */
export const updateManagerPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  // Only apply fields that were actually provided.
  const updates = Object.fromEntries(
    Object.entries(req.validated.body).filter(([, value]) => value !== undefined)
  );

  if (updates.categoryId) {
    const category = await Category.findById(updates.categoryId).select("_id").lean();
    if (!category) {
      throw ApiError.badRequest("The selected catering category does not exist.", {
        code: "VALIDATION_ERROR",
        errors: [{ field: "categoryId", message: "Category not found" }],
      });
    }
  }

  const pkg = await Package.findOneAndUpdate(
    { _id: id, managerId: req.user._id, isDeleted: false },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
});

/**
 * DELETE /api/manager/packages/:id
 * - Has bookings  -> soft delete (archived): hidden from customers, history intact.
 * - No bookings   -> permanently removed (along with wishlist entries).
 */
export const deleteManagerPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const pkg = await Package.findOne({ _id: id, managerId: req.user._id, isDeleted: false });
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const hasBookings = await Booking.exists({ packageId: pkg._id });

  if (hasBookings) {
    pkg.isDeleted = true;
    pkg.isPublished = false;
    await pkg.save();
    return sendSuccess(res, {
      archived: true,
      message:
        "This package has existing bookings, so it was archived instead of deleted. Customers can no longer see it, and your booking history stays intact.",
    });
  }

  await Promise.all([pkg.deleteOne(), Wishlist.deleteMany({ packageId: pkg._id })]);
  return sendSuccess(res, {
    archived: false,
    message: "Package deleted permanently.",
  });
});

/** PATCH /api/manager/packages/:id/publish — toggle availability. */
export const togglePackagePublish = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { isPublished } = req.validated.body;

  const pkg = await Package.findOneAndUpdate(
    { _id: id, managerId: req.user._id, isDeleted: false },
    { $set: { isPublished } },
    { returnDocument: "after" }
  ).lean();

  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
});
