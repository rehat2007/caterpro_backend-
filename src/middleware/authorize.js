import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";

/**
 * Role-based authorization middleware (use after `requireAuth`).
 *
 *   router.use(requireAuth, authorize("manager"));
 *   router.use(requireAuth, authorize("admin"));
 *
 * The role and active flag come from the fresh database user set by `requireAuth`.
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }

    if (!req.user.isActive) {
      return next(
        new ApiError(
          403,
          "Your account has been deactivated. Please contact the CaterPro team.",
          { code: ERROR_CODES.ACCOUNT_DISABLED }
        )
      );
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `This action requires a ${allowedRoles.join(" or ")} account.`
        )
      );
    }

    next();
  };
}
