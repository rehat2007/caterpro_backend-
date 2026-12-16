import { Package } from "../models/Package.js";
import { User } from "../models/User.js";
import { Wishlist } from "../models/Wishlist.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { withPackageRelations } from "../utils/format.js";
import { sendSuccess } from "../utils/response.js";

/**
 * GET /api/wishlist (customer)
 * Saved packages, newest first. Only currently visible packages are returned,
 * so packages that were removed or hidden automatically disappear from the list.
 */
export const getWishlist = asyncHandler(async (req, res) => {
  const rows = await Wishlist.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  if (rows.length === 0) return sendSuccess(res, []);

  const activeManagerIds = await User.find({ role: "manager", isActive: true }).distinct("_id");
  const packages = await Package.find({
    _id: { $in: rows.map((row) => row.packageId) },
    isDeleted: false,
    isHidden: false,
    isPublished: true,
    managerId: { $in: activeManagerIds },
  }).lean();

  const formatted = await withPackageRelations(packages);
  const packageMap = new Map(formatted.map((pkg) => [pkg._id, pkg]));

  // Preserve the wishlist order (most recently saved first).
  const ordered = rows.map((row) => packageMap.get(String(row.packageId))).filter(Boolean);
  return sendSuccess(res, ordered);
});

/** GET /api/wishlist/ids (customer) — saved package ids for heart buttons. */
export const getWishlistIds = asyncHandler(async (req, res) => {
  const rows = await Wishlist.find({ userId: req.user._id }).select("packageId").lean();
  return sendSuccess(res, rows.map((row) => String(row.packageId)));
});

/**
 * POST /api/wishlist/:packageId (customer)
 * Toggles a package in the wishlist: saves it if it isn't saved, removes it otherwise.
 */
export const toggleWishlist = asyncHandler(async (req, res) => {
  const { packageId } = req.validated.params;

  // Only publicly visible packages can be saved.
  const pkg = await Package.findById(packageId).select("isDeleted isHidden isPublished managerId").lean();
  const activeManager = pkg
    ? await User.exists({ _id: pkg.managerId, role: "manager", isActive: true })
    : null;

  if (!pkg || pkg.isDeleted || pkg.isHidden || !pkg.isPublished || !activeManager) {
    throw ApiError.notFound("This catering package is no longer available.", {
      code: "PACKAGE_NOT_FOUND",
    });
  }

  const existing = await Wishlist.findOne({ userId: req.user._id, packageId });
  if (existing) {
    await existing.deleteOne();
    return sendSuccess(res, { saved: false });
  }

  try {
    await Wishlist.create({ userId: req.user._id, packageId });
  } catch (error) {
    // Unique index race: it's already saved, which is the desired end state.
    if (error?.code !== 11000) throw error;
  }
  return sendSuccess(res, { saved: true });
});

/** DELETE /api/wishlist/:packageId (customer) — removes a saved package. */
export const removeFromWishlist = asyncHandler(async (req, res) => {
  const { packageId } = req.validated.params;
  await Wishlist.deleteOne({ userId: req.user._id, packageId });
  return sendSuccess(res, { saved: false });
});
