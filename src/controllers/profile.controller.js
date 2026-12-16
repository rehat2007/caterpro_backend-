import { ManagerProfile } from "../models/ManagerProfile.js";
import { User } from "../models/User.js";
import { sendSuccess } from "../utils/response.js";

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    role: user.role ?? "customer",
    isActive: user.isActive !== false,
    phone: user.phone ?? "",
  };
}

/** GET /api/auth/me — fresh user + role (and business profile for managers). */
export async function getMe(req, res) {
  let managerProfile = null;

  if (req.user.role === "manager") {
    const profile = await ManagerProfile.findOne({ userId: req.user._id }).lean();
    if (profile) {
      managerProfile = {
        businessName: profile.businessName,
        description: profile.description ?? "",
        contactNumber: profile.contactNumber ?? "",
        address: profile.address ?? "",
        businessImage: profile.businessImage ?? "",
      };
    }
  }

  return sendSuccess(res, { user: publicUser(req.user), managerProfile });
}

/**
 * PATCH /api/profile — update own name, phone and profile image.
 * Never accepts role, isActive, email or password from this endpoint.
 */
export async function updateProfile(req, res) {
  const { name, phone, image } = req.validated.body;

  const update = {};
  if (name !== undefined) update.name = name;
  if (phone !== undefined) update.phone = phone;
  if (image !== undefined) update.image = image === "" ? null : image;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: update },
    { returnDocument: "after", runValidators: true }
  ).lean();

  return sendSuccess(res, publicUser(user));
}
