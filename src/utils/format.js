import { Category } from "../models/Category.js";
import { ManagerProfile } from "../models/ManagerProfile.js";

/**
 * Shape a package document for API responses.
 * Keeps `categoryId`/`managerId` as convenient objects so the frontend never
 * needs extra lookups.
 */
export function formatPackage(pkg, { category, profile } = {}) {
  return {
    _id: String(pkg._id),
    name: pkg.name,
    description: pkg.description,
    category: category
      ? { _id: String(category._id), name: category.name, slug: category.slug }
      : null,
    image: pkg.image ?? "",
    gallery: pkg.gallery ?? [],
    pricePerPerson: pkg.pricePerPerson,
    minGuests: pkg.minGuests,
    menuItems: (pkg.menuItems ?? []).map((item) => ({
      _id: String(item._id),
      name: item.name,
      description: item.description ?? "",
      foodCategory: item.foodCategory ?? "Other",
      image: item.image ?? "",
    })),
    additionalInfo: pkg.additionalInfo ?? "",
    isPublished: pkg.isPublished !== false,
    isHidden: pkg.isHidden === true,
    isDeleted: pkg.isDeleted === true,
    isFeatured: pkg.isFeatured === true,
    ratingAvg: pkg.ratingAvg ?? 0,
    ratingCount: pkg.ratingCount ?? 0,
    managerId: String(pkg.managerId),
    manager: profile
      ? {
          businessName: profile.businessName,
          businessImage: profile.businessImage ?? "",
          contactNumber: profile.contactNumber ?? "",
          address: profile.address ?? "",
          description: profile.description ?? "",
        }
      : null,
    createdAt: pkg.createdAt,
    updatedAt: pkg.updatedAt,
  };
}

/**
 * Format a list of package documents in two batched queries (no N+1):
 * loads the referenced categories and manager business profiles once.
 */
export async function withPackageRelations(packages) {
  const list = Array.isArray(packages) ? packages : [packages];
  if (list.length === 0) return [];

  const categoryIds = [...new Set(list.map((p) => String(p.categoryId)))];
  const managerIds = [...new Set(list.map((p) => String(p.managerId)))];

  const [categories, profiles] = await Promise.all([
    Category.find({ _id: { $in: categoryIds } }).lean(),
    ManagerProfile.find({ userId: { $in: managerIds } }).lean(),
  ]);

  const categoryMap = new Map(categories.map((c) => [String(c._id), c]));
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

  return list.map((pkg) =>
    formatPackage(pkg, {
      category: categoryMap.get(String(pkg.categoryId)),
      profile: profileMap.get(String(pkg.managerId)),
    })
  );
}
