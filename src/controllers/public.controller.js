import mongoose from "mongoose";
import { Category } from "../models/Category.js";
import { ContactMessage } from "../models/ContactMessage.js";
import { Package } from "../models/Package.js";
import { Review } from "../models/Review.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { withPackageRelations } from "../utils/format.js";
import { escapeRegex } from "../validators/common.js";

/** ObjectIds of active catering managers — only their packages are publicly visible. */
export async function activeManagerIds() {
  return User.find({ role: "manager", isActive: true }).distinct("_id");
}

/**
 * GET /api/packages
 * Server-side search (name), category filter, price range, sorting and pagination.
 */
export async function listPackages(req, res) {
  const { search, category, minPrice, maxPrice, sort, page, limit, featured } =
    req.validated.query;

  const managerIds = await activeManagerIds();

  // Public visibility rule: published, not hidden by admin, not deleted, active manager.
  const filter = {
    isDeleted: false,
    isHidden: false,
    isPublished: true,
    managerId: { $in: managerIds },
  };

  if (search) {
    filter.name = { $regex: escapeRegex(search), $options: "i" };
  }

  if (featured === "true") {
    filter.isFeatured = true;
  }

  if (category) {
    const categoryQuery = mongoose.isValidObjectId(category)
      ? { $or: [{ slug: category }, { _id: category }] }
      : { slug: category };
    const found = await Category.findOne(categoryQuery).select("_id").lean();
    if (!found) {
      return sendSuccess(res, [], {
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      });
    }
    filter.categoryId = found._id;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.pricePerPerson = {};
    if (minPrice !== undefined) filter.pricePerPerson.$gte = minPrice;
    if (maxPrice !== undefined) filter.pricePerPerson.$lte = maxPrice;
  }

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { pricePerPerson: 1, createdAt: -1 },
    price_desc: { pricePerPerson: -1, createdAt: -1 },
  };

  const [docs, total] = await Promise.all([
    Package.find(filter)
      .sort(sortMap[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Package.countDocuments(filter),
  ]);

  const data = await withPackageRelations(docs);
  return sendSuccess(res, data, { meta: buildPaginationMeta({ page, limit, total }) });
}

/**
 * GET /api/packages/:id
 * Owners (the package's manager) and admins may also preview hidden/unpublished packages.
 */
export async function getPackage(req, res) {
  const { id } = req.validated.params;

  const pkg = await Package.findById(id).lean();
  if (!pkg || pkg.isDeleted) {
    throw ApiError.notFound("This catering package could not be found.", {
      code: "PACKAGE_NOT_FOUND",
    });
  }

  const manager = await User.findById(pkg.managerId).select("role isActive").lean();
  const managerActive = Boolean(manager && manager.role === "manager" && manager.isActive);
  const publiclyVisible = pkg.isPublished && !pkg.isHidden && managerActive;

  if (!publiclyVisible) {
    const user = req.user;
    const isAdmin = Boolean(user && user.role === "admin");
    const isOwner = Boolean(
      user && user.role === "manager" && String(pkg.managerId) === user.id
    );
    if (!isAdmin && !isOwner) {
      throw ApiError.notFound("This catering package is not available.", {
        code: "PACKAGE_NOT_FOUND",
      });
    }
  }

  const [formatted] = await withPackageRelations([pkg]);
  return sendSuccess(res, formatted);
}

/** GET /api/categories — all categories with a count of live packages (aggregation). */
export async function listCategories(_req, res) {
  const managerIds = await activeManagerIds();

  const [categories, counts] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Package.aggregate([
      {
        $match: {
          isDeleted: false,
          isHidden: false,
          isPublished: true,
          managerId: { $in: managerIds },
        },
      },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } },
    ]),
  ]);

  const countByCategory = new Map(counts.map((row) => [String(row._id), row.count]));

  return sendSuccess(
    res,
    categories.map((category) => ({
      _id: String(category._id),
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      image: category.image ?? "",
      icon: category.icon ?? "UtensilsCrossed",
      packageCount: countByCategory.get(String(category._id)) ?? 0,
    }))
  );
}

/** GET /api/testimonials — latest high-rated reviews for the home page. */
export async function listTestimonials(_req, res) {
  const reviews = await Review.find({ rating: { $gte: 4 } })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  return sendSuccess(
    res,
    reviews.map((review) => ({
      _id: String(review._id),
      customerName: review.customerName,
      customerImage: review.customerImage ?? "",
      packageName: review.packageName ?? "",
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    }))
  );
}

/** POST /api/contact — stores a message from the Contact Us form. */
export async function submitContact(req, res) {
  const { name, email, subject, message } = req.validated.body;
  await ContactMessage.create({ name, email, subject, message });

  return sendSuccess(
    res,
    {
      message:
        "Thanks for reaching out! Our team will get back to you within one business day.",
    },
    { status: 201 }
  );
}
