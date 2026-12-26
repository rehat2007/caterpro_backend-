import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load backend/.env no matter which directory the process is started from.
dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

const nodeEnv = process.env.NODE_ENV ?? "development";
const isProd = nodeEnv === "production";

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function toList(value) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function trimTrailingSlash(url) {
  return url.replace(/\/+$/, "");
}

const port = Number(process.env.PORT ?? 5000);

export const env = {
  nodeEnv,
  isProd,
  port,

  // Database (URI includes the database name, e.g. .../caterpro)
  mongoUri: required(
    "MONGODB_URI",
    isProd ? undefined : "mongodb://127.0.0.1:27017/caterpro"
  ),

  // Cross-origin + public URLs
  frontendUrls: toList(process.env.FRONTEND_URL ?? "http://localhost:3000"),
  betterAuthUrl: trimTrailingSlash(
    process.env.BETTER_AUTH_URL ?? "http://localhost:3000"
  ),
  backendUrl: trimTrailingSlash(
    process.env.BACKEND_URL ?? `http://localhost:${port}`
  ),

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
    apiKey: process.env.CLOUDINARY_API_KEY ?? "",
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    // Stripe does not support BDT: booking totals are converted at checkout.
    bdtPerUsd: Number(process.env.BDT_PER_USD ?? 120),
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  },

  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.EMAIL_FROM ?? "CaterPro <no-reply@caterpro.local>",
  },

  seed: {
    adminEmail: process.env.ADMIN_EMAIL ?? "",
    adminPassword: process.env.ADMIN_PASSWORD ?? "",
    demoManagerEmail: process.env.DEMO_MANAGER_EMAIL ?? "",
    demoManagerPassword: process.env.DEMO_MANAGER_PASSWORD ?? "",
    demoCustomerEmail: process.env.DEMO_CUSTOMER_EMAIL ?? "",
    demoCustomerPassword: process.env.DEMO_CUSTOMER_PASSWORD ?? "",
  },
};
