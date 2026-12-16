import { Category } from "../models/Category.js";
import { ManagerProfile } from "../models/ManagerProfile.js";
import { Package } from "../models/Package.js";
import { User } from "../models/User.js";
import { Wishlist } from "../models/Wishlist.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { withPackageRelations } from "../utils/format.js";
import { escapeRegex } from "../validators/common.js";
import { generateSlug } from "../utils/generators.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { createNotification } from "../services/notification.service.js";

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

/**
 * GET /api/admin/packages — every package on the platform with search + filters.
 * visibility: live | hidden | draft | removed | all (default: everything not removed)
 */
export const listAllPackages = asyncHandler(async (req, res) => {
  const { search, category, managerId, visibility, page, limit } = req.validated.query;

  let filter = { isDeleted: false };
  if (visibility === "live") filter = { isDeleted: false, isHidden: false, isPublished: true };
  if (visibility === "hidden") filter = { isDeleted: false, isHidden: true };
  if (visibility === "draft") filter = { isDeleted: false, isHidden: false, isPublished: false };
  if (visibility === "removed") filter = { isDeleted: true };
  if (visibility === "all") filter = {};

  if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };
  if (managerId) filter.managerId = managerId;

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

  const formatted = await withPackageRelations(docs);

  // Attach the owning manager's account info (email + active status) for moderation.
  const managerIds = [...new Set(docs.map((doc) => String(doc.managerId)))];
  const owners = await User.find({ _id: { $in: managerIds } })
    .select("name email role isActive")
    .lean();
  const ownerMap = new Map(owners.map((owner) => [String(owner._id), owner]));

  const items = formatted.map((pkg) => {
    const owner = ownerMap.get(pkg.managerId);
    return {
      ...pkg,
      manager: {
        businessName: pkg.manager?.businessName ?? owner?.name ?? "Unknown manager",
        businessImage: pkg.manager?.businessImage ?? "",
        contactNumber: pkg.manager?.contactNumber ?? "",
        address: pkg.manager?.address ?? "",
        description: pkg.manager?.description ?? "",
        ownerName: owner?.name ?? "",
        email: owner?.email ?? "",
        role: owner?.role ?? "",
        isActive: owner?.isActive !== false,
      },
    };
  });

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/admin/packages/:id — full package details (including removed packages). */
export const getAnyPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const pkg = await Package.findById(id).lean();
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  const owner = await User.findById(pkg.managerId).select("name email isActive").lean();

  return sendSuccess(res, {
    ...formatted,
    manager: {
      ...(formatted.manager ?? { businessName: owner?.name ?? "", businessImage: "", contactNumber: "", address: "", description: "" }),
      ownerName: owner?.name ?? "",
      email: owner?.email ?? "",
      isActive: owner?.isActive !== false,
    },
  });
});

/** PATCH /api/admin/packages/:id — admin can edit any package's information. */
export const updateAnyPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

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

  const pkg = await Package.findByIdAndUpdate(id, { $set: updates }, { returnDocument: "after" }).lean();
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
});

/** PATCH /api/admin/packages/:id/visibility — hide or restore a package. */
export const setPackageVisibility = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { isHidden } = req.validated.body;

  const pkg = await Package.findByIdAndUpdate(
    id,
    { $set: { isHidden } },
    { returnDocument: "after" }
  ).lean();
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
});

/**
 * DELETE /api/admin/packages/:id — remove an inappropriate or misleading package.
 * Always a soft delete: hidden from the catalog and wishlists, history stays intact.
 */
export const removeAnyPackage = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const pkg = await Package.findById(id);
  if (!pkg) {
    throw ApiError.notFound("Package not found.", { code: "PACKAGE_NOT_FOUND" });
  }

  if (!pkg.isDeleted) {
    pkg.isDeleted = true;
    pkg.isPublished = false;
    await pkg.save();
    await Wishlist.deleteMany({ packageId: pkg._id });

    await createNotification({
      userId: pkg.managerId,
      type: "package_removed",
      title: "A package was removed by an administrator",
      message: `“${pkg.name}” was removed from the catalog because it violated CaterPro guidelines. Existing bookings are not affected.`,
      link: "/dashboard/manager/packages",
    });
  }

  return sendSuccess(res, {
    archived: true,
    message: "Package removed from the platform. Existing bookings keep their history.",
  });
});

// ---------------------------------------------------------------------------
// Categories (full CRUD)
// ---------------------------------------------------------------------------

/** GET /api/admin/categories — all categories with total package counts. */
export const listAdminCategories = asyncHandler(async (_req, res) => {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Package.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } },
    ]),
  ]);
  const countMap = new Map(counts.map((row) => [String(row._id), row.count]));

  return sendSuccess(
    res,
    categories.map((category) => ({
      _id: String(category._id),
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      image: category.image ?? "",
      icon: category.icon ?? "UtensilsCrossed",
      packageCount: countMap.get(String(category._id)) ?? 0,
    }))
  );
});

/** POST /api/admin/categories — create a category (slug generated automatically). */
export const createCategory = asyncHandler(async (req, res) => {
  const { name, description, image, icon } = req.validated.body;
  const slug = generateSlug(name);

  if (!slug) {
    throw ApiError.badRequest("Please use a name that contains letters or numbers.", {
      code: "VALIDATION_ERROR",
      errors: [{ field: "name", message: "Name must contain letters or numbers" }],
    });
  }

  const duplicate = await Category.findOne({ $or: [{ name }, { slug }] }).lean();
  if (duplicate) {
    throw ApiError.conflict("A category with this name already exists.", { code: "DUPLICATE_CATEGORY" });
  }

  const category = await Category.create({ name, slug, description, image, icon });
  return sendSuccess(
    res,
    {
      _id: String(category._id),
      name: category.name,
      slug: category.slug,
      description: category.description,
      image: category.image,
      icon: category.icon,
      packageCount: 0,
    },
    { status: 201 }
  );
});

/** PATCH /api/admin/categories/:id — update a category (re-slugs if the name changes). */
export const updateCategory = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const updates = Object.fromEntries(
    Object.entries(req.validated.body).filter(([, value]) => value !== undefined)
  );

  const category = await Category.findById(id);
  if (!category) {
    throw ApiError.notFound("Category not found.", { code: "CATEGORY_NOT_FOUND" });
  }

  if (updates.name && updates.name !== category.name) {
    const slug = generateSlug(updates.name);
    const duplicate = await Category.findOne({
      _id: { $ne: category._id },
      $or: [{ name: updates.name }, { slug }],
    }).lean();
    if (duplicate) {
      throw ApiError.conflict("A category with this name already exists.", { code: "DUPLICATE_CATEGORY" });
    }
    updates.slug = slug;
  }

  Object.assign(category, updates);
  await category.save();

  const count = await Package.countDocuments({ categoryId: category._id, isDeleted: false });
  return sendSuccess(res, {
    _id: String(category._id),
    name: category.name,
    slug: category.slug,
    description: category.description ?? "",
    image: category.image ?? "",
    icon: category.icon ?? "UtensilsCrossed",
    packageCount: count,
  });
});

/** DELETE /api/admin/categories/:id — blocked while any package still uses the category. */
export const deleteCategory = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const category = await Category.findById(id);
  if (!category) {
    throw ApiError.notFound("Category not found.", { code: "CATEGORY_NOT_FOUND" });
  }

  const packagesUsing = await Package.countDocuments({ categoryId: category._id });
  if (packagesUsing > 0) {
    throw ApiError.conflict(
      `This category is used by ${packagesUsing} package${packagesUsing === 1 ? "" : "s"} and cannot be deleted. Reassign those packages first.`,
      { code: "CATEGORY_IN_USE" }
    );
  }

  await category.deleteOne();
  return sendSuccess(res, { deleted: true, message: "Category deleted." });
});
