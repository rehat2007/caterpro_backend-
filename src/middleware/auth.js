import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";
import { User } from "../models/User.js";

/**
 * JWT authentication middleware (Challenge 2).
 *
 * How it works:
 *  1. The frontend's Better Auth `jwt` plugin signs short-lived JWTs (15 min).
 *  2. It publishes the public keys at `${BETTER_AUTH_URL}/api/auth/jwks`.
 *  3. We verify the token's signature, issuer and audience with `jose` using the
 *     cached remote JWKS (no shared secret needed).
 *  4. We then load the FRESH user from MongoDB. Roles and `isActive` are always
 *     read from the database, so admin changes take effect immediately — the JWT
 *     is only proof of identity.
 */

let remoteJwks = null;

function getJwks() {
  if (!remoteJwks) {
    remoteJwks = createRemoteJWKSet(
      new URL(`${env.betterAuthUrl}/api/auth/jwks`),
      { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 }
    );
  }
  return remoteJwks;
}

/** Verify the Bearer token and return the fresh user, or throw an ApiError. */
async function resolveUserFromRequest(req) {
  const header = req.headers.authorization ?? "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw ApiError.unauthorized("You must be signed in to continue.", {
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  let payload;
  try {
    const result = await jwtVerify(token, getJwks(), {
      issuer: env.betterAuthUrl,
      audience: env.betterAuthUrl,
    });
    payload = result.payload;
  } catch (error) {
    const code = error?.code ?? "";
    // Signature / expiry / claim problems are the client's fault -> 401.
    if (
      code.startsWith("ERR_JWT") ||
      code.startsWith("ERR_JWS") ||
      code.startsWith("ERR_JWKS_NO_MATCHING_KEY")
    ) {
      throw ApiError.unauthorized(
        "Your session is invalid or has expired. Please sign in again.",
        { code: ERROR_CODES.UNAUTHORIZED }
      );
    }
    // Anything else (e.g. JWKS endpoint unreachable) is an upstream problem.
    console.error("[auth] Could not verify token:", error?.message ?? error);
    throw new ApiError(503, "The authentication service is temporarily unavailable. Please try again.", {
      code: "AUTH_UNAVAILABLE",
    });
  }

  // Our JWT payload defines `id`; `sub` is the standard fallback.
  const userId = payload.id ?? payload.sub;
  if (!userId || typeof userId !== "string") {
    throw ApiError.unauthorized("Your session is invalid. Please sign in again.", {
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  let user = null;
  try {
    user = await User.findById(userId).lean();
  } catch {
    user = null; // malformed ObjectId
  }

  if (!user) {
    throw ApiError.unauthorized("This account no longer exists.", {
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  if (!user.isActive) {
    throw new ApiError(
      403,
      "Your account has been deactivated. Please contact the CaterPro team.",
      { code: ERROR_CODES.ACCOUNT_DISABLED }
    );
  }

  return {
    _id: user._id,
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    role: user.role ?? "customer",
    isActive: user.isActive !== false,
    phone: user.phone ?? "",
  };
}

/** Requires a valid Bearer token + active account. Sets `req.user`. */
export async function requireAuth(req, _res, next) {
  try {
    req.user = await resolveUserFromRequest(req);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Attaches `req.user` when a valid token is present, but never rejects the request.
 * Used on public routes that show extra data to owners/admins (e.g. hidden packages).
 */
export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) return next();
  try {
    req.user = await resolveUserFromRequest(req);
  } catch {
    // Ignore invalid tokens on public routes.
  }
  next();
}
