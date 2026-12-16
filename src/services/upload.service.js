import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { env } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Where local (development) uploads are stored: backend/uploads/<folder>/ */
export const UPLOADS_ROOT = path.resolve(__dirname, "../../uploads");

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const UPLOAD_FOLDERS = ["packages", "menu", "avatars", "categories"];

function uploadToCloudinary(buffer, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `caterpro/${folder}`,
        resource_type: "image",
        transformation: [{ width: 1400, crop: "limit", quality: "auto" }],
      },
      (error, result) => {
        if (error || !result) {
          return reject(error ?? new Error("Cloudinary upload failed"));
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          provider: "cloudinary",
        });
      }
    );
    stream.end(buffer);
  });
}

/**
 * Upload an image buffer.
 * - Production: Cloudinary (when CLOUDINARY_* env vars are set).
 * - Development fallback: saves the file under backend/uploads and returns a
 *   URL served from `${BACKEND_URL}/uploads/...` so uploads work without keys.
 */
export async function uploadImage({ buffer, mimetype, folder = "packages" }) {
  const safeFolder = UPLOAD_FOLDERS.includes(folder) ? folder : "packages";

  if (isCloudinaryConfigured) {
    return uploadToCloudinary(buffer, safeFolder);
  }

  const ext = EXTENSIONS[mimetype] ?? "jpg";
  const filename = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const dir = path.join(UPLOADS_ROOT, safeFolder);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), buffer);

  return {
    url: `${env.backendUrl}/uploads/${safeFolder}/${filename}`,
    publicId: null,
    provider: "local",
  };
}
