import express from "express";
import path from "node:path";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { UPLOADS_ROOT } from "./services/upload.service.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/error.js";
import { generalLimiter } from "./middleware/rateLimiters.js";
import { ApiError } from "./utils/ApiError.js";
import { ERROR_CODES } from "./utils/codes.js";

export function createApp() {
  const app = express();

  // Behind Render's reverse proxy: needed for correct client IPs (rate limiting).
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

  // Local development uploads (used when Cloudinary is not configured).
  // In production images are served from Cloudinary's CDN instead.
  app.use(
    "/uploads",
    express.static(UPLOADS_ROOT, { maxAge: "7d", fallthrough: true })
  );

  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = same-origin / curl / server-to-server (e.g. Stripe).
        if (!origin || env.frontendUrls.includes(origin)) {
          return callback(null, true);
        }
        return callback(
          new ApiError(403, "This origin is not allowed to access the API.", {
            code: ERROR_CODES.FORBIDDEN,
          })
        );
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 86_400,
    })
  );

  if (!env.isProd) {
    app.use(morgan("dev"));
  }

  app.use(generalLimiter);

  /*
   * IMPORTANT (Phase 8): the Stripe webhook needs the RAW request body to verify
   * its signature. Mount it with express.raw() BEFORE express.json():
   *
   *   app.use(
   *     "/api/payments/stripe/webhook",
   *     express.raw({ type: "application/json" }),
   *     stripeWebhookHandler
   *   );
   */

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/", (_req, res) => {
    res.json({
      success: true,
      data: { service: "CaterPro API", health: "/api/health" },
    });
  });

  app.use("/api", routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
